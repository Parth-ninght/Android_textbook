import type { Book, Diary, Folder, Note } from '../../types';

export const modules = {
  books: { name: 'Books', label: '作家' },
  notes: { name: 'Notes', label: '记事' },
  diaries: { name: 'Diaries', label: '日记' },
};
export type Kind = keyof typeof modules;
export type Snapshot =
  | { kind: 'books'; books: Book[] }
  | { kind: 'notes'; notes: Note[]; folders: Folder[] }
  | { kind: 'diaries'; diaries: Diary[]; folders: Folder[] };

export const sections = ['chapters', 'drafts', 'outlines', 'settings', 'characters'] as const;

export function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('同步数据结构不完整或版本不兼容');
}

function rows(list: unknown, fields: string[], timed = true) {
  check(Array.isArray(list));
  const seen = new Set<string>();
  for (const item of list) {
    check(item && typeof item.id === 'string' && item.id && !seen.has(item.id));
    seen.add(item.id);
    check(fields.every(key => typeof item[key] === 'string'));
    if (timed) check(Number.isFinite(item.updatedAt) && Number.isFinite(new Date(item.updatedAt).getTime()));
    if (item.order != null) check(Number.isFinite(item.order));
    if (item.folderId != null) check(typeof item.folderId === 'string');
  }
}

export function validate(data: Snapshot) {
  if (data.kind === 'books') {
    rows(data.books, ['title', 'description']);
    for (const book of data.books) {
      check(book.coverImage == null || typeof book.coverImage === 'string');
      for (const key of sections) {
        if (key === 'chapters' || book[key] !== undefined) rows(book[key], ['title', 'content']);
      }
    }
  } else {
    rows(data.folders, ['name'], false);
    check(data.folders.every(f => f.type === (data.kind === 'notes' ? 'note' : 'diary')));
    if (data.kind === 'notes') rows(data.notes, ['title', 'content']);
    else {
      rows(data.diaries, ['date', 'content', 'weather', 'mood']);
      for (const diary of data.diaries) {
        const date = new Date(diary.date);
        check(/^\d{4}-\d{2}-\d{2}$/.test(diary.date) && Number.isFinite(date.getTime()) &&
          date.toISOString().startsWith(diary.date));
      }
    }
  }
  return data;
}
