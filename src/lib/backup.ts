import { format } from 'date-fns';
import type { Book, Diary, Folder, Note } from '../types';

export interface BackupData {
  notes?: Note[];
  noteFolders?: Folder[];
  diaries?: Diary[];
  diaryFolders?: Folder[];
  books?: Book[];
}

export function safeName(name: string) {
  const cleaned = name.replace(/[/\\?%*:|"<>\x00-\x1f]/g, '-').trim();
  const short = Array.from(cleaned).slice(0, 60).join('').replace(/[. ]+$/, '') || '未命名';
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(short) ? '_' + short : short;
}

export function bookText(book: Book) {
  return book.chapters.map(c => c.isVolume
    ? '\n==== ' + c.title + ' ====\n\n\n'
    : c.title + '\n\n' + c.content + '\n\n\n\n'
  ).join('').trim();
}

export async function buildBackup(data: BackupData, now = Date.now()) {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  zip.file('backup.json', JSON.stringify({ app: '随手记', timestamp: now, data }));
  const used = new Set(['backup.json']);
  const counters = new Map<string, number>();

  // JSZip replaces duplicate paths silently. Allocate names per directory,
  // also avoiding collisions when the user extracts on Windows.
  function path(parent: string, name: string, suffix: string) {
    const stem = parent + safeName(name);
    const key = (stem + suffix).toLowerCase();
    let n = counters.get(key) ?? 1;
    let candidate: string;
    do {
      candidate = stem + (n === 1 ? '' : ' (' + n + ')') + suffix;
      n++;
    } while (used.has(candidate.toLowerCase()));
    counters.set(key, n);
    used.add(candidate.toLowerCase());
    return candidate;
  }

  const folder = (parent: string, name: string) => path(parent, name, '') + '/';
  const text = (parent: string, name: string, value: string) => zip.file(path(parent, name, '.txt'), value);
  let rootName = 'Export_' + format(now, 'yyyyMMdd_HHmmss');
  const multiple = [data.notes, data.diaries, data.books].filter(list => list?.length).length > 1;

  function addEntries(items: (Note | Diary)[], groups: Folder[], label: string) {
    if (!items.length) return;
    const names = new Map(groups.map(f => [f.id, f.name]));
    const ids = new Set(items.map(item => item.folderId || null));
    const grouped = multiple || ids.size > 1;
    const parent = grouped ? folder('', label) : '';
    if (!grouped) rootName = names.get(items[0].folderId) || rootName;
    const directories = new Map<string, string>();
    for (const item of items) {
      const id = item.folderId;
      if (grouped && id && names.has(id) && !directories.has(id)) {
        directories.set(id, folder(parent, names.get(id)));
      }
      text(directories.get(id) ?? parent, 'title' in item ? item.title || '无标题' : item.date, item.content);
    }
  }

  addEntries(data.notes ?? [], data.noteFolders ?? [], '记事');
  addEntries(data.diaries ?? [], data.diaryFolders ?? [], '日记');
  const books = data.books ?? [];
  const separate = books.length > 1 || multiple;
  const parent = books.length && separate ? folder('', '作品') : '';
  const labels = { chapters: '正文', drafts: '草稿', outlines: '大纲', settings: '设定', characters: '角色' };
  for (const book of books) {
    const name = book.title || '未命名作品';
    if (!separate) rootName = name;
    const dir = separate ? folder(parent, name) : '';
    for (const section of Object.keys(labels) as (keyof typeof labels)[]) {
      const items = book[section];
      if (!items?.length) continue;
      const group = folder(dir, labels[section]);
      let current = group;
      for (const item of items) {
        if (item.isVolume) {
          current = folder(group, item.title || '无标题分卷');
          if (item.content) text(current, '分卷', item.content);
        } else {
          text(current, item.title || '无标题', item.title + '\n\n' + item.content);
        }
      }
    }
    if (book.chapters.length) text(dir, '全本_' + name, bookText(book));
  }
  return { zip, rootName: safeName(rootName) };
}
