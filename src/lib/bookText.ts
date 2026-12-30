import { v4 as uuid } from 'uuid';
import type { Chapter } from '../types';

// UTF-16 offsets, like textarea.selectionStart. Never split an emoji in half.
export function textBreak(text: string, start: number, limit: number) {
  let end = start + limit;
  if (end >= text.length) return text.length;
  const tail = text.slice(start + Math.floor(limit / 2), end);
  const line = tail.lastIndexOf('\n');
  if (line >= 0) return end - tail.length + line + 1;
  for (let i = end - 1; i >= end - tail.length; i--) {
    if ('。！？；.!? '.includes(text[i])) return i + 1;
  }
  if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--;
  return end;
}

export const MAX_CHAPTER_LENGTH = 24000;
export const SINGLE_FILE_LIMIT = 2 * 1024 * 1024;
const titlePattern = /^(?:第[零〇一二两三四五六七八九十百千万0-9]+[章卷回节部]|Chapter\s*\d+)/i;
const volumePattern = /^====\s*(.*?)\s*====$/;
const isHeading = (s: string) => s.length <= 160 && (titlePattern.test(s) || volumePattern.test(s));

// Decode bounded slices, including when a UTF-8 character or CRLF spans slices.
async function* lines(file: Blob) {
  const decoder = new TextDecoder();
  const size = 256 * 1024;
  let carry = '';
  let continued = false;
  for (let pos = 0; pos < file.size; pos += size) {
    const bytes = await file.slice(pos, pos + size).arrayBuffer();
    const more = pos + size < file.size;
    const text = carry + decoder.decode(bytes, { stream: more });
    const ends = /\r\n|[\r\n]/g;
    let start = 0;
    let match: RegExpExecArray | null;
    while ((match = ends.exec(text))) {
      if (more && match[0] === '\r' && ends.lastIndex === text.length) break;
      yield { text: text.slice(start, match.index), continued };
      continued = false;
      start = ends.lastIndex;
    }
    carry = text.slice(start);
    // A whole novel can be a single physical line.
    if (more && carry.length > MAX_CHAPTER_LENGTH) {
      const cut = carry.length - (carry.endsWith('\r') ? 1 : 0);
      yield { text: carry.slice(0, cut), continued };
      continued = true;
      carry = carry.slice(cut);
    }
  }
  if (carry) yield { text: carry, continued };
}

export async function parseBookText(file: File) {
  let title = file.name.replace(/\.txt$/i, '') || '导入作品';
  const chapters: Chapter[] = [];
  let heading = '';
  let body = '';
  let part = 0;
  let blank = 0;
  let autoParts = 0;
  let marked = false;
  let first: string | undefined;
  let lineNumber = 0;
  const add = (name: string, content: string, volume = false) => {
    chapters.push({ id: uuid(), title: name, content, isVolume: volume || undefined,
      wordCount: content.replace(/\s/g, '').length, updatedAt: Date.now() });
  };
  function flush(final: boolean) {
    let start = 0;
    while (body.length - start > MAX_CHAPTER_LENGTH || (final && start < body.length)) {
      const end = textBreak(body, start, MAX_CHAPTER_LENGTH);
      const name = heading || title;
      add(part ? name + '（续' + part + '）' : name, body.slice(start, end));
      if (part > 0) autoParts++;
      part++;
      start = end;
    }
    body = body.slice(start);
    if (final) {
      if (!part && heading) add(heading, '');
      part = 0;
      heading = '';
      blank = 0;
    }
  }
  function consume(line: string, continued: boolean) {
    const trimmed = line.trim();
    if (!continued && !trimmed) { blank++; return; }
    if (!continued && isHeading(trimmed)) {
      marked = true;
      flush(true);
      const volume = trimmed.match(volumePattern);
      if (volume) add(volume[1], '', true);
      else heading = trimmed;
      return;
    }
    // Older exports separate untitled sections with four newlines.
    const separator = !continued && !marked && blank >= 3 && (part || body || heading);
    if (separator) flush(true);
    if (separator && trimmed.length <= 160) {
      heading = trimmed;
    } else if (continued) {
      body += line;
    } else {
      if (body || part) body += '\n'.repeat(blank + 1);
      body += '    ' + trimmed;
    }
    blank = 0;
    flush(false);
  }
  for await (const line of lines(file)) {
    lineNumber++;
    if (lineNumber === 1 && line.text.trim() && line.text.length <= 160 && !isHeading(line.text.trim())) {
      first = line.text.trim();
      continue;
    }
    if (first !== undefined) {
      if (lineNumber === 2 && !line.text.trim()) continue;
      if (lineNumber === 3 && !line.continued && line.text.trim()) title = first;
      else consume(first, false);
      first = undefined;
    }
    consume(line.text, line.continued);
  }
  if (first !== undefined) consume(first, false);
  flush(true);
  return { title, chapters, autoParts };
}
