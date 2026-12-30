import test from 'node:test';
import assert from 'node:assert/strict';
import { bookText } from '../src/lib/backup';
import { MAX_CHAPTER_LENGTH, parseBookText, textBreak } from '../src/lib/bookText';
import { blockForChapter, locatePage, readerBlocks } from '../src/components/writer/readerBlocks';
import type { Book, Chapter } from '../src/types';

const parse = (s: string) => parseBookText(new File([s], '小说.txt'));
const plain = (s: string) => s.replace(/\s/g, '');

test('an uninterrupted million-character TXT is importable without dropping characters', async () => {
  const source = '春夏秋冬🌧'.repeat(210000) + '尾声';
  const { chapters, autoParts } = await parse(source);
  assert.ok(autoParts > 40);
  assert.equal(chapters.length, autoParts + 1);
  assert.equal(plain(chapters.map(c => c.content).join('')), source);
  assert.ok(chapters.every(c => c.content.length <= MAX_CHAPTER_LENGTH &&
    !/[\ud800-\udbff]$/.test(c.content) && c.wordCount === plain(c.content).length));
  assert.equal(new Set(chapters.map(c => c.id)).size, chapters.length);
  assert.equal(textBreak('第一段。第二段', 0, 6), 4);
  assert.equal(textBreak('第一段\n第二段', 0, 6), 4);
});

test('split long marked chapters, keep short ones and retain text after volume headings', async () => {
  const text = '一段话。'.repeat(14000);
  const { title, chapters } = await parse('作品名\r\n\r\n==== 上卷 ====\r\n卷首语\r\n第一章 开始\r\n' +
    text + '\r\nChapter 2\r\n结尾');
  assert.equal(title, '作品名');
  assert.equal(chapters[0].isVolume, true);
  assert.equal(chapters[1].content.trim(), '卷首语');
  assert.equal(chapters[2].title, '第一章 开始');
  assert.equal(plain(chapters.slice(2, -1).map(c => c.content).join('')), text);
  assert.equal(chapters.at(-1).title, 'Chapter 2');
  assert.equal(chapters.at(-1).content.trim(), '结尾');
});

test('TXT roundtrip keeps the first volume, chapter titles and blank lines', async () => {
  const original = '==== 第一卷 ====\n\n\n第一章\n\n甲\n\n乙\n\n\n\n第二章\n\n丙';
  const { chapters } = await parse(original);
  assert.deepEqual(chapters.map(c => c.title), ['第一卷', '第一章', '第二章']);
  assert.equal(chapters[1].content, '    甲\n\n    乙');
  const again = await parse(bookText({ chapters } as Book));
  assert.deepEqual(again.chapters.map(c => [c.title, c.content]), chapters.map(c => [c.title, c.content]));
  assert.equal((await parse('第一章\n\n正文')).chapters[0].title, '第一章');
  assert.equal((await parse('  \n\n')).chapters.length, 0);
});

test('preserve UTF-8 and CRLF across 256 KiB boundaries and avoid giant headings', async () => {
  const line = 'a'.repeat(256 * 1024 - 1);
  for (const sep of ['🌿', '\r\n']) {
    const text = line + sep + '字\n第二章 结局\n完';
    const { chapters } = await parse(text);
    assert.equal(plain(chapters.slice(0, -1).map(c => c.content).join('')), plain(line + sep + '字'));
    assert.equal(chapters.at(-1).title, '第二章 结局');
  }
  const { chapters } = await parse('第一章' + line + '\n\n尾声');
  assert.ok(chapters.every(c => c.title.length < 160));
  assert.equal(plain(chapters.map(c => c.content).join('')), '第一章' + line + '尾声');
});

test('reader windows keep original IDs, offsets, content and order even for old oversized chapters', () => {
  const chapters = Array.from({ length: 300 }, (_, i) => ({
    id: String(i), title: '第' + i + '章', content: i === 3 ? '山'.repeat(1050000) : '正文',
    updatedAt: 0, wordCount: 2,
  } as Chapter));
  const blocks = readerBlocks(chapters);
  assert.ok(blocks.every(b => b.pieces.length <= 24 &&
    b.pieces.reduce((n, p) => n + p.end - p.start, 0) <= 12000));
  assert.equal(blocks.flatMap(b => b.pieces.map(p => p.chapter.content.slice(p.start, p.end))).join(''),
    chapters.map(c => c.content).join(''));
  blocks.forEach((b, i) => b.pieces.forEach(p =>
    assert.equal(blockForChapter(blocks, p.chapter.id, p.start), i)));
  assert.deepEqual(locatePage([3, 7, 12], 4), { index: 1, page: 1 });
  assert.deepEqual(locatePage([3, 7, 12], 22), { index: 2, page: 12 });
  assert.deepEqual(locatePage([3, 7, 12], 45), { index: 2, page: 12 });
});
