import JSZip from 'jszip';
import type { Diary, Note } from '../types';
import { check, sections, validate, type Kind, type Snapshot } from './sync/model';
export { modules, sections, validate, type Kind, type Snapshot } from './sync/model';

const sectionNames = { chapters: '章节', drafts: '草稿', outlines: '大纲', settings: '设定', characters: '角色' };

function filename(index: number, name: string) {
  const clean = (name || '未命名').replace(/[/\\?%*:|"<>\x00-\x1f]/g, '-').trim();
  return String(index + 1).padStart(4, '0') + '-' + Array.from(clean).slice(0, 40).join('').replace(/[. ]+$/, '');
}

export async function pack(data: Snapshot) {
  validate(data);
  const zip = new JSZip();
  function text(path: string, item: { content: string }) {
    const { content, ...meta } = item;
    zip.file(path, content);
    return { ...meta, contentFile: path };
  }

  const manifest: Record<string, unknown> = { version: 2, kind: data.kind };
  if (data.kind === 'books') {
    manifest.books = data.books.map((book, index) => {
      const dir = filename(index, book.title) + '/';
      const meta: Record<string, unknown> = { ...book };
      const cover = book.coverImage?.match(/^(data:image\/([a-z0-9.+-]+);base64,)([\s\S]+)$/i);
      if (cover) {
        const path = dir + '封面.' + (cover[2] === 'jpeg' ? 'jpg' : cover[2]);
        zip.file(path, cover[3], { base64: true, compression: 'STORE' });
        delete meta.coverImage;
        meta.cover = { path, prefix: cover[1] };
      }
      for (const key of sections) {
        if (!book[key]) continue;
        let folder = dir + sectionNames[key] + '/';
        meta[key] = book[key].map((doc, i) => {
          const stem = filename(i, doc.title);
          if (doc.isVolume) folder = dir + sectionNames[key] + '/' + stem + '/';
          return text(folder + (doc.isVolume ? '分卷' : stem) + '.txt', doc);
        });
      }
      return meta;
    });
  } else {
    manifest.folders = data.folders;
    const dirs = new Map(data.folders.map((f, i) => [f.id, filename(i, f.name) + '/']));
    const items = data.kind === 'notes' ? data.notes : data.diaries;
    manifest[data.kind] = items.map((item: Note | Diary, i) =>
      text((dirs.get(item.folderId) || '') + filename(i, 'title' in item ? item.title : item.date) + '.md', item));
  }
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  return zip.generateAsync({ type: 'base64', compression: 'DEFLATE', compressionOptions: { level: 4 } });
}

export function legacy(kind: Kind, raw: string): Snapshot {
  const data = JSON.parse(raw);
  if (kind === 'books') return validate({ kind, books: data });
  return validate({ kind, [kind]: data[kind], folders: data.folders } as Snapshot);
}

export async function unpack(kind: Kind, base64: string): Promise<Snapshot> {
  const zip = await JSZip.loadAsync(base64, { base64: true, checkCRC32: true });
  const used = new Set<string>();
  const file = (path: string) => {
    check(typeof path === 'string' && path && !used.has(path));
    used.add(path);
    const entry = zip.file(path);
    check(entry);
    return entry;
  };
  if (!zip.file('manifest.json')) return legacy(kind, await file('_metadata.json').async('string'));
  const data = JSON.parse(await file('manifest.json').async('string'));
  check(data.version === 2 && data.kind === kind);
  delete data.version;
  async function restore(items: { contentFile?: string; content: string }[]) {
    check(Array.isArray(items));
    for (const item of items) {
      item.content = await file(item.contentFile).async('string');
      delete item.contentFile;
    }
  }
  if (kind === 'books') {
    check(Array.isArray(data.books));
    for (const book of data.books) {
      if (book.cover) {
        check(typeof book.cover.prefix === 'string' && /^data:image\/[a-z0-9.+-]+;base64,$/i.test(book.cover.prefix));
        book.coverImage = book.cover.prefix + await file(book.cover.path).async('base64');
        delete book.cover;
      }
      for (const key of sections) if (book[key] !== undefined) await restore(book[key]);
    }
  } else {
    await restore(data[kind]);
  }
  return validate(data);
}
