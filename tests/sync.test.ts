import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';
import { legacy, pack, unpack, type Snapshot } from '../src/lib/syncHelper';
import { merge } from '../src/lib/syncMerge';
import { syncOne } from '../src/lib/sync';
import { createDav } from '../src/lib/webdavClient';

const markdown = '# 你好🌱\r\n![照片](data:image/png;base64,YWJj)\n<audio controls src="data:audio/mp3;base64,ZA=="></audio>';
const note = (id: string, content = markdown) => ({ id, title: '同名/记事', order: 1, updatedAt: 1, content });
const notes = (...items: ReturnType<typeof note>[]) => ({ kind: 'notes' as const, notes: items, folders: [] });
const diary = { id: 'd', content: markdown, order: 1, updatedAt: 1, date: '2026-12-26', mood: 'smile', weather: 'sun' };
const chapter = (id: string) => ({ id, title: '第一章', updatedAt: 1, wordCount: 2, content: '正文' });
const book = {
  id: 'b', title: '../小说', description: '简介', coverImage: 'data:image/jpeg;base64,/9j/2Q==', updatedAt: 1,
  chapters: [{ ...chapter('v'), isVolume: true, content: '' }, chapter('1'), chapter('2')],
  drafts: [chapter('3')], settings: [chapter('4')], characters: [chapter('5')], outlines: [chapter('6')],
  lastReadChapterId: '1', lastReadPage: 2,
};

test('ZIP round trip preserves markdown, attachments, same-day diaries and all book sections', async () => {
  const cases: Snapshot[] = [
    { kind: 'books', books: [book] },
    { kind: 'diaries', diaries: [diary, { ...diary, id: 'd2' }], folders: [] },
    { kind: 'notes', notes: [note('1'), note('2'), { ...note('3'), folderId: 'f' }], folders: [{ id: 'f', name: '日常', order: 1, type: 'note' }] },
  ];
  for (const data of cases) {
    const content = await pack(data);
    assert.deepEqual(await unpack(data.kind, content), data);
    const zip = await JSZip.loadAsync(content, { base64: true });
    const files = Object.keys(zip.files);
    assert.ok(!files.some(f => f.split('/').includes('..')));
    assert.ok(!(await zip.file('manifest.json').async('string')).includes('base64,YWJj'));
    if (data.kind === 'books') {
      assert.equal(files.filter(f => f.endsWith('.txt')).length, 7);
      assert.equal(await zip.file(files.find(f => f.endsWith('.jpg'))).async('base64'), '/9j/2Q==');
    } else {
      assert.equal(files.filter(f => f.endsWith('.md')).length, data.kind === 'diaries' ? 2 : 3);
    }
  }
});

test('different chapters and concurrent additions merge, same chapter edits keep both versions', () => {
  const base = { kind: 'books' as const, books: [book] };
  const a = structuredClone(base), b = structuredClone(base);
  a.books[0].chapters[1].content = '甲';
  b.books[0].chapters[2].content = '乙';
  b.books[0].chapters.push(chapter('4'));
  const first = merge(a, b, base);
  assert.equal(first.conflicts, 0);
  assert.ok(first.data.kind === 'books');
  assert.deepEqual(first.data.books[0].chapters.map(x => x.content), ['', '甲', '乙', '正文']);
  b.books[0].chapters[1].content = '丙';
  const second = merge(a, b, base);
  assert.ok(second.data.kind === 'books');
  assert.equal(second.conflicts, 1);
  assert.deepEqual(second.data.books[0].chapters.map(x => x.content), ['', '丙', '甲', '乙', '正文']);
});

function phone(initial: Snapshot) {
  let local = initial;
  let base: Snapshot;
  let etag: string | undefined;
  return {
    edit(data: Snapshot) { local = data; },
    async load() { return { local, base, etag }; },
    async save(data: Snapshot, key: string, next: Snapshot, nextTag?: string) { local = data; base = next; etag = nextTag; },
  };
}

const settings = { bringToFrontOnEdit: true, webdavUrl: 'https://example.org/dav/', webdavUser: '甲', webdavPassword: '模拟密码' };
function cloud() {
  const files = new Map<string, string>();
  const methods: string[] = [];
  let writes = 0;
  let cachedReads = 0;
  const dav = createDav(settings, async req => {
    methods.push(req.method);
    const name = req.url.split('/').pop();
    if (req.method === 'MKCOL') return { status: 201 };
    if (req.method === 'GET' && files.has(name) && req.ifNoneMatch === '"' + writes + '"') {
      cachedReads++;
      return { status: 304 };
    }
    if (req.method === 'GET') return files.has(name)
      ? { status: 200, content: files.get(name), etag: '"' + writes + '"' } : { status: 404 };
    assert.equal(req.method, 'PUT');
    if (files.has(name)) assert.equal(req.etag, '"' + writes + '"');
    else assert.ok(req.create);
    files.set(name, req.content);
    writes++;
    return { status: 201, etag: '"' + writes + '"' };
  });
  return { files, dav, methods, writes: () => writes, cachedReads: () => cachedReads };
}

// Compare the exact file contents and check every request, including MKCOL.
async function downloadTwice(server: ReturnType<typeof cloud>, device: ReturnType<typeof phone>) {
  const before = new Map(server.files);
  const { local: { kind } } = await device.load();
  const run = async () => {
    const start = server.methods.length;
    const result = await syncOne(server.dav, kind, true, msg => assert.fail(msg), device);
    const methods = server.methods.slice(start);
    assert.ok(methods.length && methods.every(method => method === 'GET'), methods.join(', '));
    assert.deepEqual(server.files, before);
    return result;
  };
  const result = await run();
  const first = structuredClone(await device.load());
  assert.equal(await run(), result === '云端无备份' ? result : '本机无变化');
  assert.deepEqual(await device.load(), first);
  return first;
}

test('download restores locally deleted notes and folders on 304, retaining local edits and additions', async () => {
  const server = cloud();
  const original: Snapshot = {
    kind: 'notes', folders: [{ id: 'f', type: 'note', name: '旅行', order: 1 }],
    notes: [{ ...note('1'), folderId: 'f' }, note('2')],
  };
  server.files.set('Notes.zip', await pack(original));
  const device = phone(notes());
  await syncOne(server.dav, 'notes', true, msg => assert.fail(msg), device);
  device.edit(notes(note('2', '本机改写'), note('3', '本机新增')));
  const state = await downloadTwice(server, device);
  assert.deepEqual(state.local, { ...original, notes: [original.notes[0], note('2', '本机改写'), note('3', '本机新增')] });
  assert.deepEqual(state.base, original);
  assert.equal(server.cachedReads(), 2);
  assert.equal(server.writes(), 0);
  await syncOne(server.dav, 'notes', false, msg => assert.fail(msg), device);
  assert.deepEqual(await unpack('notes', server.files.get('Notes.zip')), state.local);
  assert.equal(server.writes(), 1);
});

test('download preserves diaries missing on either side and does not duplicate conflicts after a fresh GET', async () => {
  const server = cloud();
  const original: Snapshot = { kind: 'diaries', folders: [], diaries: [diary, { ...diary, id: 'local' }, { ...diary, id: 'cloud' }] };
  const a = phone(original), b = phone(original);
  await syncOne(server.dav, 'diaries', false, () => true, a);
  await syncOne(server.dav, 'diaries', true, () => true, b);
  a.edit({ ...original, diaries: [{ ...diary, content: '云端修改' }, original.diaries[2]] });
  await syncOne(server.dav, 'diaries', false, () => true, a);
  b.edit({ ...original, diaries: [{ ...diary, content: '本机修改' }, original.diaries[1]] });
  const { local, base } = await downloadTwice(server, b);
  assert.deepEqual(base, (await a.load()).local);
  assert.ok(local.kind === 'diaries');
  assert.equal(local.diaries.length, 4);
  assert.equal(local.diaries[0].content, '云端修改');
  assert.equal(local.diaries[1].content, '本机修改');
  assert.equal(local.diaries[1].syncConflict, true);
  assert.deepEqual(local.diaries.slice(2), original.diaries.slice(1));
});

test('download never creates a directory, migrates legacy JSON or repairs a damaged ZIP remotely', async () => {
  const server = cloud();
  const device = phone(notes(note('local')));
  assert.deepEqual((await downloadTwice(server, device)).local, notes(note('local')));
  server.files.set('Notes.json', JSON.stringify(notes(note('cloud'))));
  assert.deepEqual((await downloadTwice(server, device)).local, notes(note('local'), note('cloud')));
  server.files.set('Notes.zip', 'broken');
  const before = new Map(server.files);
  await assert.rejects(syncOne(server.dav, 'notes', true, msg => assert.fail(msg), device), /损坏/);
  assert.deepEqual(server.files, before);
  assert.ok(server.methods.every(method => method === 'GET'));
});

test('two phones upgrade JSON once, merge independent notes, handle conflicts and repeated sync', async () => {
  const { dav, files, writes } = cloud();
  const old = JSON.stringify({ notes: [note('0')], folders: [] });
  files.set('Notes.json', old);
  const a = phone(notes(note('1'))), b = phone(notes(note('2')));
  const sync = (device: typeof a, only = false) => syncOne(dav, 'notes', only, () => true, device);
  await sync(a);
  await sync(b);
  await sync(a, true);
  assert.equal(files.get('Notes.json'), old);
  assert.equal(writes(), 2);
  assert.deepEqual(await a.load(), await b.load());
  const shared = (await a.load()).local;
  assert.ok(shared.kind === 'notes');
  assert.equal(shared.notes.length, 3);
  for (const [device, content] of [[a, '甲'], [b, '乙']] as const) {
    device.edit(notes(...shared.notes.map(n => n.id === '1' ? { ...n, content } : n)));
  }
  await sync(a);
  assert.match(await sync(b), /冲突副本/);
  await sync(a);
  await sync(b);
  const result = (await a.load()).local;
  assert.ok(result.kind === 'notes');
  assert.equal(result.notes.length, 4);
  assert.deepEqual(await a.load(), await b.load());
  assert.equal(writes(), 4);
});

test('delete requires confirmation and edit wins over deletion', async () => {
  const { dav, writes } = cloud();
  const a = phone(notes(note('1')));
  await syncOne(dav, 'notes', false, () => true, a);
  a.edit(notes());
  assert.equal(await syncOne(dav, 'notes', false, () => false, a), '已跳过');
  assert.equal(writes(), 1);
  await syncOne(dav, 'notes', false, () => true, a);
  assert.equal(writes(), 2);
  assert.deepEqual(merge(notes(), notes(note('1', '新内容')), notes(note('1'))).data, notes(note('1', '新内容')));
});

test('bad archive never falls back to stale JSON or overwrites local data', async () => {
  const { dav, files, writes } = cloud();
  const a = phone(notes(note('1')));
  files.set('Notes.zip', 'broken');
  files.set('Notes.json', JSON.stringify(notes()));
  await assert.rejects(syncOne(dav, 'notes', false, () => true, a), /损坏/);
  assert.equal(writes(), 0);
  assert.deepEqual((await a.load()).local, notes(note('1')));
  assert.throws(() => legacy('books', '{}'));
  const zip = await JSZip.loadAsync(await pack(notes(note('1'))), { base64: true });
  zip.remove(Object.keys(zip.files).find(f => f.endsWith('.md')));
  await assert.rejects(unpack('notes', await zip.generateAsync({ type: 'base64' })));
});

test('WebDAV distinguishes 404, auth, temporary failure and precondition failure', async () => {
  for (const status of [401, 403, 429, 500]) {
    const dav = createDav(settings, async () => ({ status }));
    await assert.rejects(dav.read('Notes.zip'));
    await assert.rejects(dav.test());
  }
  const dav = createDav(settings, async req => req.method === 'GET'
    ? { status: 200, content: 'new', etag: '"1"' } : { status: 412 });
  const current = await dav.read('Notes.zip');
  await assert.rejects(dav.write('Notes.zip', 'abc', current), /云端内容已变化/);
  await assert.rejects(dav.write('Notes.zip', 'abc', { content: 'old' }), /云端内容已变化/);
});

test('diary conflicts keep both original bodies and flag only the copy', async () => {
  const snapshot = (content: string): Snapshot => ({ kind: 'diaries', diaries: [{ ...diary, content }], folders: [] });
  const { data } = merge(snapshot('甲'), snapshot('乙'), snapshot('旧'));
  assert.ok(data.kind === 'diaries');
  assert.deepEqual(data.diaries.map(d => d.content), ['乙', '甲']);
  assert.equal(data.diaries[1].syncConflict, true);
  assert.deepEqual(await unpack('diaries', await pack(data)), data);
});

test('changes during upload remain on the device and force another sync', async () => {
  const { dav } = cloud();
  const a = phone(notes(note('1')));
  const later = notes(note('1', '临时修改'));
  const upload = dav.write.bind(dav);
  dav.write = async (...args) => {
    const tag = await upload(...args);
    a.edit(later);
    return tag;
  };
  await assert.rejects(syncOne(dav, 'notes', false, () => true, a), /上传期间/);
  assert.deepEqual((await a.load()).local, later);
  assert.equal((await a.load()).base, undefined);
});

test('conditional GET skips the ZIP body and still protects the next upload', async () => {
  const { dav, writes, cachedReads } = cloud();
  const a = phone(notes(note('1')));
  await syncOne(dav, 'notes', false, () => true, a);
  assert.equal(await syncOne(dav, 'notes', false, () => true, a), '本机无变化');
  assert.equal(cachedReads(), 1);
  a.edit(notes(note('1', '编辑后的内容')));
  await syncOne(dav, 'notes', true, () => true, a);
  assert.equal(writes(), 1);
  assert.equal((await a.load()).etag, '"1"');
  await syncOne(dav, 'notes', false, () => true, a);
  assert.equal(writes(), 2);
  assert.equal(cachedReads(), 3);
  assert.equal((await a.load()).etag, '"2"');
});

test('weak, missing or mismatched validators cannot authorize an unchanged read', async () => {
  for (const tag of [undefined, 'W/"v"', 'bad']) {
    const dav = createDav(settings, async req => {
      assert.equal(req.ifNoneMatch, undefined);
      return { status: 304 };
    });
    await assert.rejects(dav.read('Books.zip', tag), /304/);
  }
  const dav = createDav(settings, async () => ({ status: 304, etag: '"other"' }));
  await assert.rejects(dav.read('Books.zip', '"v"'), /304/);
});

test('download recovers books and nested sections in both directions, two-way sync still asks before deletion', async () => {
  const full = { kind: 'books' as const, books: [book] };
  const reduced = structuredClone(full);
  for (const section of ['chapters', 'drafts', 'settings', 'characters', 'outlines'] as const) {
    reduced.books[0][section].pop();
  }
  assert.equal(merge(full, reduced, full).deletions, 5);
  assert.equal(merge(reduced, full, full).deletions, 5);
  const server = cloud();
  const { dav, writes } = server;
  const a = phone(full), b = phone(full);
  await syncOne(dav, 'books', false, () => true, a);
  await syncOne(dav, 'books', true, () => true, b);
  a.edit(reduced);
  assert.deepEqual((await downloadTwice(server, a)).local, full);
  a.edit({ kind: 'books', books: [] });
  assert.deepEqual((await downloadTwice(server, a)).local, full);
  a.edit(reduced);
  assert.equal(await syncOne(dav, 'books', false, () => false, a), '已跳过');
  await syncOne(dav, 'books', false, () => true, a);
  assert.equal(await syncOne(dav, 'books', false, msg => { assert.match(msg, /5 项/); return false; }, b), '已跳过');
  const result = await downloadTwice(server, b);
  assert.deepEqual(result.local, full);
  assert.deepEqual(result.base, reduced);
  assert.equal(writes(), 2);
});

test('retry after successful PUT but failed local save never duplicates a conflict copy', async () => {
  const { dav, writes } = cloud();
  const a = phone(notes(note('1', '原文'))), b = phone(notes());
  await syncOne(dav, 'notes', false, () => true, a);
  await syncOne(dav, 'notes', true, () => true, b);
  a.edit(notes(note('1', '甲')));
  b.edit(notes(note('1', '乙')));
  await syncOne(dav, 'notes', false, () => true, a);
  const failing = { ...b, async save() { throw new Error('disk full'); } };
  await assert.rejects(syncOne(dav, 'notes', false, () => true, failing), /云端已更新/);
  const before = writes();
  await syncOne(dav, 'notes', false, () => true, b);
  const { local } = await b.load();
  assert.ok(local.kind === 'notes');
  assert.deepEqual(local.notes.map(row => row.content), ['甲', '乙']);
  assert.equal(writes(), before);
});

test('undefined optional properties round trip without repeated uploads on servers without ETags', async () => {
  let file: string;
  let writes = 0;
  const dav = createDav(settings, async req => {
    if (req.method === 'GET') return file ? { status: 200, content: file } : { status: 404 };
    if (req.method === 'PUT') { file = req.content; writes++; }
    return { status: 201 };
  });
  const a = phone({ kind: 'notes', folders: [], notes: [{ ...note('1'), folderId: undefined }] });
  await syncOne(dav, 'notes', false, () => true, a);
  await syncOne(dav, 'notes', false, () => true, a);
  assert.equal(writes, 1);
});

test('concurrent sort and text edits are both kept, and orphaned notes return to 全部', () => {
  const original = notes(note('1'));
  const sorted = notes({ ...note('1'), order: 10 });
  const updated = notes({ ...note('1', '新正文'), updatedAt: 2 });
  const merged = merge(sorted, updated, original);
  assert.deepEqual(merged.data, notes({ ...note('1', '新正文'), updatedAt: 2, order: 10 }));
  const orphan: Snapshot = { kind: 'notes', folders: [], notes: [{ ...note('1'), folderId: 'gone' }] };
  const recovered = merge(orphan, notes());
  assert.ok(recovered.data.kind === 'notes');
  assert.equal(recovered.data.notes[0].folderId, null);
});

test('invalid dates and duplicate content references are rejected before merging', async () => {
  assert.throws(() => legacy('diaries', JSON.stringify({ folders: [], diaries: [{ ...diary, date: '2026-02-30' }] })));
  const zip = await JSZip.loadAsync(await pack(notes(note('1'), note('2'))), { base64: true });
  const manifest = JSON.parse(await zip.file('manifest.json').async('string'));
  manifest.notes[1].contentFile = manifest.notes[0].contentFile;
  zip.file('manifest.json', JSON.stringify(manifest));
  await assert.rejects(unpack('notes', await zip.generateAsync({ type: 'base64' })));
});
