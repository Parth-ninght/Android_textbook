import type { Diary, Note } from '../types';

type Entry = Note | Diary;
export type SortMode = 'custom' | 'newest' | 'oldest';

// Group before taking a page. A recently opened older entry can otherwise
// insert a later page above the current scroll position.
export function diaryMonths(entries: Diary[]) {
  const groups = new Map<string, Diary[]>();
  for (const entry of entries) {
    const month = entry.date.slice(0, 7);
    const group = groups.get(month);
    if (group) group.push(entry);
    else groups.set(month, [entry]);
  }
  return groups;
}

export function visibleEntries<T extends Entry>(entries: T[], folderId: string | null, sortMode: SortMode) {
  return entries.filter(item => folderId === null || item.folderId === folderId).sort((a, b) => {
    if (sortMode === 'newest') return b.updatedAt - a.updatedAt;
    if (sortMode === 'oldest') return a.updatedAt - b.updatedAt;
    return (b.order ?? b.updatedAt) - (a.order ?? a.updatedAt);
  });
}

export function reorderEntries<T extends Entry>(entries: T[], visible: T[], from: string, to: string, now = Date.now()): T[] {
  const ids = visible.map(item => item.id);
  const start = ids.indexOf(from), end = ids.indexOf(to);
  if (start === -1 || end === -1 || start === end) return entries;
  ids.splice(start, 1);
  ids.splice(end, 0, from);
  const orders = new Map(ids.map((id, index) => [id, now - index * 1000]));
  return entries.map(item => orders.has(item.id) ? { ...item, order: orders.get(item.id) } : item);
}

export function removeSelection<T extends Entry>(entries: T[], ids: Set<string>, folders: Set<string>): T[] {
  return entries.filter(item => !ids.has(item.id)).map(item =>
    item.folderId && folders.has(item.folderId) ? { ...item, folderId: null } : item);
}

export function bringToFront<T extends Entry>(entries: T[], id: string, now = Date.now()): T[] {
  const maxOrder = entries.reduce((max, item) => Math.max(max, item.order ?? 0, item.updatedAt), 0);
  return entries.map(item => item.id === id ? { ...item, order: Math.max(now, maxOrder + 1) } : item);
}
