import React from 'react';
import { Book, Chapter } from '../../types';
import { v4 as uuidv4 } from 'uuid';
import { exportToZip } from '../../lib/export';
import { addMissingVolumes } from '../../lib/books';
import { validate } from '../../lib/sync/model';
import { formatIndentContent } from './utils';
import { parseBookText, SINGLE_FILE_LIMIT } from '../../lib/bookText';

export async function importSingleChapterFile(
  file: File,
  activeBook: Book,
  updateBook: (bookId: string, updates: Partial<Book>) => void
): Promise<void> {
  if (file.size > SINGLE_FILE_LIMIT) {
    alert('单个章节文件不能超过2MB，如果您想导入整本小说，请使用旁边的"导入拆分"功能！');
    return;
  }

  try {
    const text = await file.text();
    const title = file.name.replace(/\.txt$/i, '');
    const formattedContent = formatIndentContent(text).trim();

    const newChapter: Chapter = {
      id: uuidv4(),
      title: title || '导入章节',
      content: formattedContent,
      wordCount: formattedContent.replace(/\s/g, '').length,
      updatedAt: Date.now()
    };

    updateBook(activeBook.id, {
      chapters: [...activeBook.chapters, newChapter],
      updatedAt: Date.now()
    });

    alert(`成功导入为单章：${title}`);
  } catch (err: any) {
    alert('导入失败：' + err.message);
  }
}

export async function importTxtFile(
  file: File,
  activeBook: Book | undefined,
  setBooks: React.Dispatch<React.SetStateAction<Book[]>>,
  updateBook: (bookId: string, updates: Partial<Book>) => void
): Promise<void> {
  try {
    const { title, chapters: importedChapters, autoParts } = await parseBookText(file);
    const count = importedChapters.filter(c => !c.isVolume).length;
    if (!count) {
      alert('没有找到可导入的章节，请检查 TXT 内容。');
      return;
    }
    const tip = autoParts ? '超长正文已自动分段，续段以“续”标记。' : '';
    if (activeBook) {
      updateBook(activeBook.id, {
        chapters: [...activeBook.chapters, ...importedChapters]
      });
      alert(`成功追加 ${count} 章。${tip}`);
    } else {
      const now = Date.now();
      const newBook: Book = {
        id: uuidv4(),
        title,
        description: '',
        chapters: importedChapters,
        outlines: [],
        settings: [],
        characters: [],
        updatedAt: now,
        order: now
      };
      setBooks(current => [...addMissingVolumes([newBook]), ...current]);
      alert(`成功导入TXT为新作品：${title}，共 ${count} 章。${tip}`);
    }
  } catch (err) {
    console.error(err);
    alert('导入失败，请检查文件是否损坏。');
  }
}

export async function importZipBackup(
  file: File,
  setBooks: React.Dispatch<React.SetStateAction<Book[]>>
): Promise<void> {
  try {
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(file, { checkCRC32: true });
    let importedCount = 0;
    const backupFile = zip.file('backup.json');
    if (backupFile) {
      const content = await backupFile.async('string');
      const backup = JSON.parse(content);
      if (backup.data && backup.data.books) {
        const now = Date.now();
        validate({ kind: 'books', books: backup.data.books });
        const importedBooks = backup.data.books.map((b: Book, idx: number) => ({
          ...b,
          id: uuidv4(),
          order: b.order || (now - idx * 1000)
        }));
        setBooks(current => [...addMissingVolumes(importedBooks), ...current]);
        importedCount = importedBooks.length;
      }
    }

    if (importedCount > 0) {
      alert(`成功导入 ${importedCount} 部作品！`);
    } else {
      alert('导入失败：压缩包中没有可识别的备忘录作品备份格式 (backup.json)。');
    }
  } catch (err) {
    console.error(err);
    alert('导入失败，请检查压缩文件。');
  }
}

export function exportBooksToZip(books: Book[], selectedIds?: string[]) {
  const booksToExport = selectedIds && selectedIds.length > 0
    ? books.filter(b => selectedIds.includes(b.id))
    : books;
  exportToZip({ books: booksToExport });
}
