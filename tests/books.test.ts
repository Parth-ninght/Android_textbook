import assert from 'node:assert/strict';
import test from 'node:test';
import type { Book, Diary } from '../src/types';
import { addMissingVolumes, discardBlankDocument, isBlankBook } from '../src/lib/books';
import { buildBackup } from '../src/lib/backup';
import { merge } from '../src/lib/syncMerge';

const chapter = { id: 'c', title: '第一章', content: '', updatedAt: 1, wordCount: 0 };
const book: Book = { id: 'b', title: '未命名作品', description: '', chapters: [], updatedAt: 1 };

test('book cleanup preserves covers, character-only books, existing blank chapters and late edits', () => {
  assert.equal(isBlankBook(book), true);
  assert.equal(isBlankBook({ ...book, coverImage: 'image' }), false);
  assert.equal(isBlankBook({ ...book, characters: [chapter] }), false);
  const created = { bookId: 'b', section: 'chapters' as const, id: 'new', title: '第二章' };
  const blank = { ...chapter, id: 'new', title: '第二章' };
  const books = [{ ...book, chapters: [chapter, blank] }];
  assert.deepEqual(discardBlankDocument(books, created)[0].chapters, [chapter]);
  const edited = [{ ...book, chapters: [chapter, { ...blank, content: '刚输入的正文' }] }];
  assert.equal(discardBlankDocument(edited, created), edited);
});

test('two devices upgrading old books add only one header per section', () => {
  const old = [{ ...book, chapters: [chapter], characters: [chapter] }];
  const left = addMissingVolumes(old);
  const right = addMissingVolumes(structuredClone(old));
  assert.equal(addMissingVolumes(left), left);
  const { data } = merge({ kind: 'books', books: left }, { kind: 'books', books: right }, { kind: 'books', books: old });
  assert.ok(data.kind === 'books');
  assert.equal(data.books[0].chapters.length, 2);
  assert.equal(data.books[0].characters.length, 2);
  assert.equal(old[0].chapters.length, 1);
});

test('local backup keeps same-name notes, same-day diaries and drafts without replacing paths', async () => {
  const diary: Diary = { id: '1', date: '2026-03-01', content: '上午', mood: 'smile', weather: 'sun', updatedAt: 1, order: 1 };
  const note = { id: 'a', title: '../记录', content: '甲', order: 1, updatedAt: 1 };
  const data = {
    notes: [note, { ...note, id: 'b', content: '乙' }],
    diaries: [diary, { ...diary, id: '2', content: '下午' }],
    books: [{ ...book, drafts: [{ ...chapter, content: '草稿内容' }] }],
  };
  const { zip } = await buildBackup(data);
  const paths = Object.keys(zip.files).filter(name => name.endsWith('.txt'));
  assert.equal(paths.length, 5);
  assert.ok(paths.every(name => !name.split('/').includes('..')));
  const bodies = await Promise.all(paths.map(name => zip.file(name).async('string')));
  assert.deepEqual(bodies.sort(), ['甲', '乙', '上午', '下午', '第一章\n\n草稿内容'].sort());
  assert.deepEqual(JSON.parse(await zip.file('backup.json').async('string')).data, data);
});
