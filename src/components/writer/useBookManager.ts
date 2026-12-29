import { useState, useEffect, useRef } from 'react';
import { useLocalStorage } from '../../store';
import { Book, Chapter, DocItem, AppSettings } from '../../types';
import { v4 as uuidv4 } from 'uuid';
import { DocItemType, BookTabType, StatsModalData } from './types';
import { addMissingVolumes, discardBlankDocument, isBlankBook, type NewDocument } from '../../lib/books';
import { getNextChapterTitle } from './utils';

export function useBookManager(settings: AppSettings) {
  const [books, setBooks, booksStatus] = useLocalStorage<Book[]>('app_books', []);
  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [activeOutlineId, setActiveOutlineId] = useState<string | null>(null);
  const [activeSettingId, setActiveSettingId] = useState<string | null>(null);
  const [activeCharacterId, setActiveCharacterId] = useState<string | null>(null);
  const [bookTab, setBookTab] = useLocalStorage<BookTabType>('writer_bookTab', 'chapters');
  const [statsModal, setStatsModal] = useState<StatsModalData | null>(null);
  const [bookSession, setBookSession] = useState<{ time: number; words: number } | null>(null);

  const createdDocument = useRef<NewDocument | null>(null);
  const createdBook = useRef<string | null>(null);

  useEffect(() => {
    if (booksStatus === 'ready') setBooks(addMissingVolumes);
  }, [booksStatus, setBooks]);

  // Unmounting inputs flush their last keystrokes before this effect runs.
  useEffect(() => {
    if (activeChapterId || activeDraftId || activeOutlineId || activeSettingId || activeCharacterId) return;
    const created = createdDocument.current;
    createdDocument.current = null;
    if (created) setBooks(prev => discardBlankDocument(prev, created));
  }, [activeChapterId, activeDraftId, activeOutlineId, activeSettingId, activeCharacterId, setBooks]);

  useEffect(() => {
    const id = createdBook.current;
    if (activeBookId || !id) return;
    createdBook.current = null;
    setBooks(prev => {
      const book = prev.find(b => b.id === id);
      return book && isBlankBook(book) ? prev.filter(b => b !== book) : prev;
    });
  }, [activeBookId, setBooks]);

  const activeBook = books.find(b => b.id === activeBookId);
  const activeChapter = activeBook?.chapters.find(c => c.id === activeChapterId);
  const activeDraft = activeBook?.drafts?.find(d => d.id === activeDraftId);
  const activeOutline = activeBook?.outlines?.find(o => o.id === activeOutlineId);
  const activeSetting = activeBook?.settings?.find(s => s.id === activeSettingId);
  const activeCharacter = activeBook?.characters?.find(c => c.id === activeCharacterId);

  const getNextOrder = (currentOrder?: number, isRead = false) => {
    const shouldBring = isRead
      ? settings.bringToFrontOnRead !== false
      : settings.bringToFrontOnEdit !== false;
    if (!shouldBring) return currentOrder ?? 0;
    const maxOrder = books.reduce((max, b) => Math.max(max, b.order ?? 0, b.updatedAt ?? 0), 0);
    return Math.max(Date.now(), maxOrder + 1);
  };

  const createBook = () => {
    const now = Date.now();
    const maxOrder = books.reduce((max, b) => Math.max(max, b.order ?? 0, b.updatedAt ?? 0), 0);
    const newBook: Book = {
      id: uuidv4(),
      title: '未命名作品',
      description: '',
      chapters: [],
      outlines: [],
      settings: [],
      characters: [],
      updatedAt: now,
      order: Math.max(now, maxOrder + 1)
    };
    createdBook.current = newBook.id;
    setBooks(prev => [newBook, ...prev]);
    setActiveBookId(newBook.id);
    setBookTab('chapters');
    setBookSession({ time: now, words: 0 });
  };

  const updateBook = (id: string, updates: Partial<Book>, isReadAction = false) => {
    const now = Date.now();
    setBooks(prev =>
      prev.map(b => {
        if (b.id !== id) return b;
        const updated = {
          ...b,
          ...updates,
          ...(isReadAction ? { lastOpenedAt: now } : { updatedAt: now }),
          order: getNextOrder(b.order, isReadAction)
        };
        if ('coverImage' in updates && (!updates.coverImage || updates.coverImage === '')) {
          delete updated.coverImage;
        }
        return updated;
      })
    );
  };

  const deleteBook = (id: string) => {
    setBooks(books.filter(b => b.id !== id));
    setActiveBookId(null);
    setBookSession(null);
    setActiveChapterId(null);
    setActiveDraftId(null);
    setActiveOutlineId(null);
    setActiveSettingId(null);
    setActiveCharacterId(null);
  };

  const deleteSelectedBooks = (selectedIds: string[]) => {
    if (confirm(`确定要删除选中的 ${selectedIds.length} 本作品吗？此操作无法撤销。`)) {
      setBooks(books.filter(b => !selectedIds.includes(b.id)));
    }
  };

  const enterBook = (bookId: string) => {
    const book = books.find(b => b.id === bookId);
    if (book) {
      updateBook(bookId, { lastOpenedAt: Date.now() }, true);
      setActiveBookId(bookId);
      setBookTab('chapters');
      const totalWords = book.chapters.reduce((sum, c) => sum + c.wordCount, 0);
      setBookSession({ time: Date.now(), words: totalWords });
    }
  };

  const createVolume = (bookId: string) => {
    const book = books.find(b => b.id === bookId);
    if (!book) return;
    const now = Date.now();
    const newVolume: Chapter = {
      id: uuidv4(),
      title: '新分卷',
      content: '',
      wordCount: 0,
      updatedAt: now,
      isVolume: true
    };
    setBooks(prev =>
      prev.map(b =>
        b.id === bookId
          ? {
              ...b,
              chapters: [...b.chapters, newVolume],
              updatedAt: now,
              order: getNextOrder(b.order, false)
            }
          : b
      )
    );
  };

  const createChapter = (bookId: string) => {
    const book = books.find(b => b.id === bookId);
    if (!book) return;
    const now = Date.now();

    let newChapters = [...book.chapters];
    const hasVolume = newChapters.some(c => c.isVolume);
    if (!hasVolume) {
      newChapters.push({
        id: uuidv4(),
        title: '第一卷',
        content: '',
        wordCount: 0,
        updatedAt: now,
        isVolume: true
      });
    }

    const newChapter: Chapter = {
      id: uuidv4(),
      title: getNextChapterTitle(book),
      content: '',
      wordCount: 0,
      updatedAt: now
    };
    newChapters.push(newChapter);

    setBooks(prev =>
      prev.map(b =>
        b.id === bookId
          ? {
              ...b,
              chapters: newChapters,
              updatedAt: now,
              order: getNextOrder(b.order, false)
            }
          : b
      )
    );
    createdDocument.current = { bookId, section: 'chapters', id: newChapter.id, title: newChapter.title };
    setActiveChapterId(newChapter.id);
  };

  const updateChapter = (bookId: string, chapterId: string, updates: Partial<Chapter>) => {
    const now = Date.now();
    setBooks(prev =>
      prev.map(b => {
        if (b.id !== bookId) return b;
        const updatedChapters = b.chapters.map(c => {
          if (c.id !== chapterId) return c;
          const updatedContent = updates.content !== undefined ? updates.content : c.content;
          return {
            ...c,
            ...updates,
            wordCount: updatedContent.replace(/\s/g, '').length,
            updatedAt: now
          };
        });
        return {
          ...b,
          chapters: updatedChapters,
          updatedAt: now,
          order: getNextOrder(b.order, false)
        };
      })
    );
  };

  const deleteChapter = (bookId: string, chapterId: string) => {
    const now = Date.now();
    setBooks(prev =>
      prev.map(b =>
        b.id === bookId
          ? {
              ...b,
              chapters: b.chapters.filter(c => c.id !== chapterId),
              updatedAt: now,
              order: getNextOrder(b.order, false)
            }
          : b
      )
    );
    setActiveChapterId(null);
  };

  const deleteSelectedChapters = (selectedIds: string[]) => {
    if (!activeBook) return;
    const now = Date.now();
    const remaining = activeBook.chapters.filter(c => !selectedIds.includes(c.id));
    setBooks(prev =>
      prev.map(b =>
        b.id === activeBook.id
          ? {
              ...b,
              chapters: remaining,
              updatedAt: now,
              order: getNextOrder(b.order, false)
            }
          : b
      )
    );
  };

  const createDraft = (bookId: string) => {
    const now = Date.now();
    const newDraft: Chapter = {
      id: uuidv4(),
      title: '新草稿',
      content: '',
      wordCount: 0,
      updatedAt: now
    };
    setBooks(prev =>
      prev.map(b =>
        b.id === bookId
          ? {
              ...b,
              drafts: [...(b.drafts || []), newDraft],
              updatedAt: now,
              order: getNextOrder(b.order, false)
            }
          : b
      )
    );
    createdDocument.current = { bookId, section: 'drafts', id: newDraft.id, title: newDraft.title };
    setActiveDraftId(newDraft.id);
  };

  const updateDraft = (bookId: string, draftId: string, updates: Partial<Chapter>) => {
    const now = Date.now();
    setBooks(prev =>
      prev.map(b => {
        if (b.id !== bookId) return b;
        const updatedDrafts = (b.drafts || []).map(d => {
          if (d.id !== draftId) return d;
          const updatedContent = updates.content !== undefined ? updates.content : d.content;
          return {
            ...d,
            ...updates,
            wordCount: updatedContent.replace(/\s/g, '').length,
            updatedAt: now
          };
        });
        return {
          ...b,
          drafts: updatedDrafts,
          updatedAt: now,
          order: getNextOrder(b.order, false)
        };
      })
    );
  };

  const deleteDraft = (bookId: string, draftId: string) => {
    const now = Date.now();
    setBooks(prev =>
      prev.map(b =>
        b.id === bookId
          ? {
              ...b,
              drafts: (b.drafts || []).filter(d => d.id !== draftId),
              updatedAt: now,
              order: getNextOrder(b.order, false)
            }
          : b
      )
    );
    setActiveDraftId(null);
  };

  const insertDraft = (draftId: string, position: number) => {
    if (!activeBook) return;
    const draft = activeBook.drafts?.find(d => d.id === draftId);
    if (!draft) return;

    const newChapter: Chapter = {
      ...draft,
      id: uuidv4(),
      updatedAt: Date.now()
    };

    let targetIndex = activeBook.chapters.length;
    let textChapterCount = 0;
    for (let i = 0; i < activeBook.chapters.length; i++) {
      if (!activeBook.chapters[i].isVolume) {
        textChapterCount++;
      }
      if (textChapterCount === position) {
        targetIndex = i;
        break;
      }
    }

    const newChapters = [...activeBook.chapters];
    newChapters.splice(targetIndex, 0, newChapter);
    const newDrafts = (activeBook.drafts || []).filter(d => d.id !== draft.id);

    updateBook(activeBook.id, { chapters: newChapters, drafts: newDrafts });
    setActiveDraftId(null);
    setBookTab('chapters');
  };

  const createDocItem = (
    bookId: string,
    type: DocItemType,
    isVolume: boolean = false,
    targetVolumeId?: string
  ) => {
    const book = books.find(b => b.id === bookId);
    if (!book) return;

    let items = [...(book[type] || [])];
    const now = Date.now();

    if (!isVolume) {
      const hasVolume = items.some(i => i.isVolume);
      if (!hasVolume) {
        items.push({
          id: uuidv4(),
          title:
            type === 'outlines' ? '默认大纲' : type === 'settings' ? '默认设定' : '主要角色',
          content: '',
          updatedAt: now,
          isVolume: true
        });
      }
    }

    const newItem: DocItem = {
      id: uuidv4(),
      title:
        type === 'outlines'
          ? isVolume
            ? '新大纲卷'
            : '新大纲'
          : type === 'settings'
          ? isVolume
            ? '新设定卷'
            : '新设定'
          : isVolume
          ? '新角色卷'
          : '新角色',
      content: '',
      updatedAt: now,
      isVolume: isVolume
    };

    if (targetVolumeId && !isVolume) {
      const volIndex = items.findIndex(i => i.id === targetVolumeId);
      if (volIndex !== -1) {
        let insertIndex = volIndex + 1;
        while (insertIndex < items.length && !items[insertIndex].isVolume) {
          insertIndex++;
        }
        items.splice(insertIndex, 0, newItem);
      } else {
        items.push(newItem);
      }
    } else {
      items.push(newItem);
    }

    setBooks(prev =>
      prev.map(b =>
        b.id === bookId
          ? { ...b, [type]: items, updatedAt: now, order: getNextOrder(b.order, false) }
          : b
      )
    );
    if (!isVolume) {
      createdDocument.current = { bookId, section: type, id: newItem.id, title: newItem.title };
      if (type === 'outlines') setActiveOutlineId(newItem.id);
      else if (type === 'settings') setActiveSettingId(newItem.id);
      else setActiveCharacterId(newItem.id);
    }
  };

  const updateDocItem = (
    bookId: string,
    type: DocItemType,
    itemId: string,
    updates: Partial<DocItem>
  ) => {
    const now = Date.now();
    setBooks(prev =>
      prev.map(b => {
        if (b.id !== bookId) return b;
        const updatedItems = (b[type] || []).map(item =>
          item.id === itemId ? { ...item, ...updates, updatedAt: now } : item
        );
        return {
          ...b,
          [type]: updatedItems,
          updatedAt: now,
          order: getNextOrder(b.order, false)
        };
      })
    );
  };

  const deleteDocItem = (bookId: string, type: DocItemType, itemId: string) => {
    const now = Date.now();
    setBooks(prev =>
      prev.map(b =>
        b.id === bookId
          ? {
              ...b,
              [type]: (b[type] || []).filter(item => item.id !== itemId),
              updatedAt: now,
              order: getNextOrder(b.order, false)
            }
          : b
      )
    );
    if (type === 'outlines') setActiveOutlineId(null);
    else if (type === 'settings') setActiveSettingId(null);
    else setActiveCharacterId(null);
  };

  const deleteSelectedDocItems = (bookId: string, type: DocItemType, itemIds: string[]) => {
    const now = Date.now();
    setBooks(prev =>
      prev.map(b =>
        b.id === bookId
          ? {
              ...b,
              [type]: (b[type] || []).filter(item => !itemIds.includes(item.id)),
              updatedAt: now,
              order: getNextOrder(b.order, false)
            }
          : b
      )
    );
  };

  const moveDocItemsToVolume = (
    bookId: string,
    type: DocItemType,
    itemIds: string[],
    targetVolumeId: string
  ) => {
    const now = Date.now();
    setBooks(prev =>
      prev.map(b => {
        if (b.id !== bookId) return b;
        const currentItems = b[type] || [];
        const itemsToMove = currentItems.filter(i => itemIds.includes(i.id) && !i.isVolume);
        const remainingItems = currentItems.filter(i => !itemIds.includes(i.id) || i.isVolume);
        const targetVolIndex = remainingItems.findIndex(i => i.id === targetVolumeId && i.isVolume);
        if (targetVolIndex === -1) return b;

        const newItems = [...remainingItems];
        newItems.splice(targetVolIndex + 1, 0, ...itemsToMove);
        return {
          ...b,
          [type]: newItems,
          updatedAt: now,
          order: getNextOrder(b.order, false)
        };
      })
    );
  };

  const handleExitChapter = () => setActiveChapterId(null);
  const handleExitDraft = () => setActiveDraftId(null);
  const handleExitOutline = () => setActiveOutlineId(null);
  const handleExitSetting = () => setActiveSettingId(null);
  const handleExitCharacter = () => setActiveCharacterId(null);

  const handleExitBook = () => {
    if (activeBook && settings.showWritingStats && bookSession) {
      const currentWords = activeBook.chapters.reduce((sum, c) => sum + c.wordCount, 0);
      const wordsWritten = currentWords - bookSession.words;
      const minutesSpent = Math.max(1, Math.round((Date.now() - bookSession.time) / 60000));

      if (wordsWritten > 0) {
        const speed = Math.round(wordsWritten / minutesSpent);
        setStatsModal({ words: wordsWritten, minutes: minutesSpent, speed });
      }
    }
    setActiveBookId(null);
    setBookSession(null);
    setActiveChapterId(null);
    setActiveDraftId(null);
    setActiveOutlineId(null);
    setActiveSettingId(null);
    setActiveCharacterId(null);
  };

  return {
    booksStatus,
    books,
    setBooks,
    activeBookId,
    setActiveBookId,
    activeChapterId,
    setActiveChapterId,
    activeDraftId,
    setActiveDraftId,
    activeOutlineId,
    setActiveOutlineId,
    activeSettingId,
    setActiveSettingId,
    activeCharacterId,
    setActiveCharacterId,
    bookTab,
    setBookTab,
    statsModal,
    setStatsModal,
    activeBook,
    activeChapter,
    activeDraft,
    activeOutline,
    activeSetting,
    activeCharacter,
    createBook,
    updateBook,
    deleteBook,
    deleteSelectedBooks,
    enterBook,
    createVolume,
    createChapter,
    updateChapter,
    deleteChapter,
    deleteSelectedChapters,
    createDraft,
    updateDraft,
    deleteDraft,
    insertDraft,
    createDocItem,
    updateDocItem,
    deleteDocItem,
    deleteSelectedDocItems,
    moveDocItemsToVolume,
    handleExitChapter,
    handleExitDraft,
    handleExitOutline,
    handleExitSetting,
    handleExitCharacter,
    handleExitBook
  };
}
