import type { Book, Chapter, DocItem } from '../types';

export type BookSection = 'chapters' | 'drafts' | 'outlines' | 'settings' | 'characters';
export type NewDocument = { bookId: string; section: BookSection; id: string; title: string };

const volumeTitles = {
  chapters: '第一卷', outlines: '默认大纲', settings: '默认设定', characters: '主要角色',
};

// Two devices opening the same older book should generate the same missing
// volume header, even when one of them has already edited its first chapter.
export function addMissingVolumes(books: Book[]) {
  let changed = false;
  const result = books.map(book => {
    let updated = book;
    for (const section of Object.keys(volumeTitles) as (keyof typeof volumeTitles)[]) {
      const entries = book[section];
      if (!entries?.length || entries[0].isVolume) continue;
      const prefix = 'default:' + section + ':' + book.id;
      let id = prefix;
      const ids = new Set(entries.map(row => row.id));
      for (let i = 1; ids.has(id); i++) id = prefix + ':' + i;
      const header: Chapter = {
        id, title: volumeTitles[section], content: '', wordCount: 0, updatedAt: book.updatedAt, isVolume: true,
      };
      updated = { ...updated, [section]: [header, ...entries] };
      changed = true;
    }
    return updated;
  });
  return changed ? result : books;
}

// Only the newly created, untouched placeholder may be discarded on exit.
// Existing empty chapters may be intentional parts of a writing plan.
export function discardBlankDocument(books: Book[], created: NewDocument) {
  const index = books.findIndex(book => book.id === created.bookId);
  if (index < 0) return books;
  const book = books[index];
  const entries: DocItem[] = book[created.section] ?? [];
  const item = entries.find(entry => entry.id === created.id);
  if (!item || item.isVolume || item.content.trim() || (item.title.trim() && item.title !== created.title)) return books;
  const result = books.slice();
  result[index] = { ...book, [created.section]: entries.filter(entry => entry.id !== item.id) };
  return result;
}

export function isBlankBook(book: Book) {
  return (!book.title.trim() || book.title === '未命名作品') && !book.description.trim() && !book.coverImage &&
    !book.chapters.length && !book.drafts?.length && !book.outlines?.length &&
    !book.settings?.length && !book.characters?.length;
}
