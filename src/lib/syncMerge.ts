import { v4 as uuid } from 'uuid';
import type { Diary, Note } from '../types';
import { sections, validate, type Snapshot } from './sync/model';

export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((value, i) => same(value, b[i]));
  }
  // JSON omits undefined fields, while IndexedDB preserves them.
  const keys = Object.keys(a).filter(key => a[key] !== undefined);
  return keys.length === Object.keys(b).filter(key => b[key] !== undefined).length &&
    keys.every(k => Object.hasOwn(b, k) && same(a[k], b[k]));
}

type Row = { id: string; syncConflictOf?: string; updatedAt?: number; title?: string; name?: string };
const readingFields = ['lastOpenedAt', 'lastReadChapterId', 'lastReadPage', 'lastReadPosition'];
const automatic = new Set(['updatedAt', 'wordCount', ...readingFields]);

export function merge(local: Snapshot, remote: Snapshot, base?: Snapshot, mode: 'sync' | 'download' = 'sync') {
  let conflicts = 0;
  let deletions = 0;
  // Preserve whichever side reordered the existing items. Insert new items
  // next to the preceding item on their device, including volume headers.
  function list<T extends Row>(left: T[], right: T[], before: T[] = [], books = false): T[] {
    const index = (rows: T[]) => new Map(rows.map(item => [item.id, item]));
    const localById = index(left), remoteById = index(right), baseById = index(before);
    const copies = new Map<string, T[]>();
    for (const item of right) {
      if (!item.syncConflictOf || localById.has(item.id) || baseById.has(item.id)) continue;
      const group = copies.get(item.syncConflictOf) ?? [];
      group.push(item);
      copies.set(item.syncConflictOf, group);
    }
    const common = (rows: T[]) => rows.map(item => item.id).filter(id => localById.has(id) && remoteById.has(id) && baseById.has(id));
    const [primary, secondary] = same(common(left), common(before)) ? [remoteById, localById] : [localById, remoteById];
    const after = new Map<string, string[]>();
    let anchor = '';
    for (const id of secondary.keys()) {
      if (primary.has(id)) anchor = id;
      else {
        if (!after.has(anchor)) after.set(anchor, []);
        after.get(anchor).push(id);
      }
    }
    const ids = [...(after.get('') || [])];
    for (const id of primary.keys()) ids.push(id, ...(after.get(id) || []));
    const result: T[] = [];
    for (const id of ids) {
      const a = localById.get(id), c = remoteById.get(id), old = baseById.get(id);
      if (!a || !c) {
        const existing = a || c;
        // Only infer deletion for an item known to be on both sides before.
        // If someone edited it meanwhile, keep the edited version.
        if (mode === 'sync' && old && same(existing, old)) deletions++;
        else result.push(existing);
        continue;
      }
      if (same(a, c)) { result.push(a); continue; }
      // Taking a changed book wholesale would also take any section deletions.
      // On download keep its metadata, but merge its lists just like top-level rows.
      const changed = same(c, old) ? a : same(a, old) ? c : undefined;
      if (changed) {
        if (books && mode === 'download') {
          const restored = { ...changed };
          for (const key of sections) {
            if (old[key]?.length) restored[key] = list(a[key] ?? [], c[key] ?? [], old[key]);
          }
          result.push(restored);
          continue;
        }
        if (books) {
          for (const key of sections) {
            if (!old[key]?.length) continue;
            const retained = new Set((changed[key] ?? []).map((item: Row) => item.id));
            for (const item of old[key]) if (!retained.has(item.id)) deletions++;
          }
        }
        result.push(changed);
        continue;
      }

      const newer = (a.updatedAt || 0) > (c.updatedAt || 0) ? a : c;
      const merged = { ...newer };
      let conflict = false;
      for (const key of new Set([...Object.keys(a), ...Object.keys(c)])) {
        if (books && sections.some(section => section === key)) continue;
        if (same(a[key], c[key])) continue;
        if (automatic.has(key)) continue;
        if (old && same(a[key], old[key])) {
          if (key in c) merged[key] = c[key];
          else delete merged[key];
        } else if (old && same(c[key], old[key])) {
          if (key in a) merged[key] = a[key];
          else delete merged[key];
        } else if (key !== 'order') {
          conflict = true;
        }
      }
      if (conflict) {
        const copy = { ...a, id: uuid(), syncConflictOf: a.id };
        if ('title' in copy) copy.title = (a.title || '未命名') + '（冲突副本）';
        else if ('name' in copy) copy.name = a.name + '（冲突副本）';
        else Object.assign(copy, { syncConflict: true });
        // The preceding PUT may have succeeded before the local commit failed.
        // Reuse its exact copy on retry, without hiding later edits.
        const exists = copies.get(a.id)?.some(item => same(item, { ...copy, id: item.id }));
        result.push(c);
        if (!exists) {
          conflicts++;
          result.push(copy);
        }
        continue;
      }
      if ('wordCount' in merged && 'content' in merged && typeof merged.content === 'string') {
        merged.wordCount = merged.content.replace(/\s/g, '').length;
      }
      if (books) {
        for (const key of sections) {
          if (!a[key] && !c[key]) continue;
          merged[key] = list(a[key] || [], c[key] || [], old?.[key]);
        }
        const reading = (a['lastOpenedAt'] || 0) > (c['lastOpenedAt'] || 0) ? a : c;
        for (const key of readingFields) {
          if (key in reading) merged[key] = reading[key];
        }
      }
      result.push(merged);
    }
    return result;
  }

  let data: Snapshot;
  if (local.kind === 'books' && remote.kind === 'books') {
    data = { kind: 'books', books: list(local.books, remote.books, base?.kind === 'books' ? base.books : [], true) };
  } else if (local.kind === 'notes' && remote.kind === 'notes') {
    const prev = base?.kind === 'notes' ? base : undefined;
    data = { kind: 'notes', notes: list(local.notes, remote.notes, prev?.notes), folders: list(local.folders, remote.folders, prev?.folders) };
  } else if (local.kind === 'diaries' && remote.kind === 'diaries') {
    const prev = base?.kind === 'diaries' ? base : undefined;
    data = { kind: 'diaries', diaries: list(local.diaries, remote.diaries, prev?.diaries), folders: list(local.folders, remote.folders, prev?.folders) };
  } else {
    throw new Error('同步模块不匹配');
  }
  if (data.kind !== 'books') {
    const folders = new Set(data.folders.map(f => f.id));
    // A new entry can survive the deletion of its folder on another phone.
    const rehome = <T extends Note | Diary>(item: T): T =>
      item.folderId && !folders.has(item.folderId) ? { ...item, folderId: null } : item;
    if (data.kind === 'notes') data.notes = data.notes.map(rehome);
    else data.diaries = data.diaries.map(rehome);
  }
  return { data: validate(data), conflicts, deletions };
}
