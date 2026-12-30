import type { Chapter } from '../../types';
import { textBreak } from '../../lib/bookText';

export interface ReaderBlock {
  pieces: { chapter: Chapter; start: number; end: number }[];
  weight: number;
}

// Store offsets only. A large existing chapter (including one restored from a
// ZIP) still has a single title, editor, chapter ID and export.
export function readerBlocks(chapters: Chapter[]) {
  const blocks: ReaderBlock[] = [];
  const limit = 12000;
  for (const chapter of chapters) {
    let start = 0;
    do {
      const end = textBreak(chapter.content, start, limit);
      const weight = end - start + (start ? 0 : chapter.title.length + 80);
      let block = blocks[blocks.length - 1];
      const afterVolume = block?.pieces.at(-1)?.chapter.isVolume;
      if (!block || (block.weight + weight > limit && !afterVolume) || block.pieces.length >= 24) {
        block = { pieces: [], weight: 0 };
        blocks.push(block);
      }
      block.pieces.push({ chapter, start, end });
      block.weight += weight;
      start = end;
    } while (start < chapter.content.length);
  }
  return blocks;
}

export function blockForChapter(blocks: ReaderBlock[], id?: string, offset = 0) {
  return blocks.findIndex(b => b.pieces.some(p =>
    p.chapter.id === id && p.start <= offset && (offset < p.end || p.start === p.end)
  ));
}

export function locatePage(counts: number[], page: number) {
  let index = 0;
  while (index < counts.length - 1 && page > counts[index]) page -= counts[index++];
  return { index, page: Math.max(1, Math.min(page, counts[index] || 1)) };
}
