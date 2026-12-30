import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Book } from '../../types';
import type { ReaderSettings } from './types';
import { blockForChapter, locatePage, readerBlocks } from './readerBlocks';

type Target = { index: number; page?: number; chapter?: string; top?: number; legacyPage?: number };

export function useReaderWindow(book: Book, settings: ReaderSettings, visibleId: string | null,
  setVisibleId: (id: string | null) => void) {
  const container = useRef<HTMLDivElement>(null);
  const vertical = settings.mode === 'v-scroll';
  const blocks = useMemo(() => readerBlocks(book.chapters), [book.chapters]);
  const [target, move] = useState<Target>(() => {
    const saved = book.lastReadPosition;
    if (saved) {
      const index = blockForChapter(blocks, saved.chapterId, saved.offset);
      if (index >= 0) return { index, page: saved.page };
    }
    const chapter = book.lastReadChapterId || visibleId;
    const index = blockForChapter(blocks, chapter);
    if (blocks.length > 1 && index >= 0) return { index, chapter };
    if (book.lastReadPage > 1) return { index: 0, legacyPage: book.lastReadPage };
    return { index: Math.max(0, index), chapter };
  });
  const index = Math.max(0, Math.min(blocks.length - 1, target.index));
  const first = vertical ? Math.max(0, index - 1) : index;
  const mounted = blocks.slice(first, index + (vertical ? 2 : 1));
  const sizes = useRef({ key: '', pages: [] as number[], measured: new Set<number>() });
  const localPage = useRef(1);
  const previousTarget = useRef<Target>(null);
  const [info, setInfo] = useState({ currentPage: 1, totalPages: 1, estimated: false });
  const [viewport, resize] = useState('');
  useLayoutEffect(() => {
    const el = container.current;
    let last = el.clientWidth + 'x' + el.clientHeight;
    const observer = new ResizeObserver(() => {
      const next = el.clientWidth + 'x' + el.clientHeight;
      if (next !== last && el.clientWidth && el.clientHeight) {
        last = next;
        resize(next);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const sections = () => Array.from(container.current.querySelectorAll<HTMLElement>('[data-reader-block]'));
  const offset = (el: HTMLElement) => el.getBoundingClientRect().top -
    container.current.getBoundingClientRect().top + container.current.scrollTop;

  function report(page: number, section: HTMLElement) {
    const { pages, measured } = sizes.current;
    const currentPage = pages.slice(0, index).reduce((a, b) => a + b, page);
    const totalPages = pages.reduce((a, b) => a + b, 0);
    localPage.current = page;
    setInfo(prev => prev.currentPage === currentPage && prev.totalPages === totalPages &&
      prev.estimated === (measured.size < blocks.length) ? prev :
      { currentPage, totalPages, estimated: measured.size < blocks.length });
    const rect = container.current.getBoundingClientRect();
    const parts = Array.from(section.querySelectorAll<HTMLElement>('[data-chapter-id]'));
    const current = parts.find(el => {
      const box = el.getBoundingClientRect();
      return vertical ? box.bottom > rect.top + 1 : box.right > rect.left + 1;
    }) || parts.at(-1);
    const id = current?.dataset.chapterId;
    if (id && id !== visibleId) setVisibleId(id);
  }

  // Measure only mounted text. The slider uses estimates for sections never
  // visited at this size. Resume positions use the actual local page instead.
  useLayoutEffect(() => {
    const el = container.current;
    const h = el.clientHeight, w = el.clientWidth;
    if (!h || !w || !blocks.length) return;
    const key = [w, h, settings.fontSize, vertical].join(':');
    if (sizes.current.key !== key || sizes.current.pages.length !== blocks.length) {
      const chars = Math.max(1, ((vertical ? Math.min(800, w) : w) - 40) / settings.fontSize);
      const lines = Math.max(1, (h - (vertical ? 0 : 80)) / (settings.fontSize * 1.8));
      sizes.current = { key, pages: blocks.map(b => Math.ceil(b.weight / (chars * lines))), measured: new Set() };
    }
    const { pages, measured } = sizes.current;
    const nodes = sections();
    nodes.forEach((node, i) => {
      pages[first + i] = Math.max(1, vertical ? Math.ceil(node.offsetHeight / h) : Math.round(el.scrollWidth / w));
      measured.add(first + i);
    });
    const section = nodes[index - first];
    const fresh = previousTarget.current !== target;
    if (fresh && target.legacyPage) {
      move(locatePage(pages, target.legacyPage));
      return;
    }
    previousTarget.current = target;
    let page = fresh ? target.page || 1 : localPage.current;
    const anchor = fresh && target.chapter && Array.from(section.querySelectorAll<HTMLElement>('[data-chapter-id]'))
      .find(item => item.dataset.chapterId === target.chapter);
    if (vertical) {
      const start = offset(section);
      const top = anchor ? offset(anchor) - start : fresh && target.top !== undefined
        ? target.top : (Math.min(page, pages[index]) - 1) * h;
      el.scrollLeft = 0;
      el.scrollTop = start + top;
      page = Math.max(1, Math.floor((el.scrollTop - start + 1) / h) + 1);
      if (index === blocks.length - 1 && el.scrollTop + h >= el.scrollHeight - 1) page = pages[index];
    } else {
      if (anchor) {
        const x = anchor.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft;
        page = Math.floor(x / w) + 1;
      }
      page = Math.min(pages[index], Math.max(1, page));
      el.scrollTop = 0;
      el.scrollLeft = (page - 1) * w;
    }
    report(page, section);
  }, [blocks, target, viewport, settings.fontSize, vertical]);

  function onScroll() {
    const el = container.current;
    if (!vertical || !blocks.length || !el.clientHeight) return;
    const nodes = sections();
    const bottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
    let i = nodes.length - 1;
    if (!bottom) while (i > 0 && offset(nodes[i]) > el.scrollTop + 1) i--;
    const top = el.scrollTop - offset(nodes[i]);
    if (first + i !== index) {
      // Compensate for the height removed or inserted above the viewport.
      move({ index: first + i, top });
      return;
    }
    const page = bottom ? sizes.current.pages[index] : Math.floor((top + 1) / el.clientHeight) + 1;
    if (page !== localPage.current || blocks[index].pieces.length > 1) report(Math.max(1, page), nodes[i]);
  }

  function seek(page: number) {
    const pages = sizes.current.pages;
    if (!pages.length) return;
    const dest = locatePage(pages, page);
    // One step back from a block's first page must land on the measured
    // last page of the previous block, even when its estimate was too low.
    const backAcrossBlock = !vertical && page === info.currentPage - 1 && dest.index < index;
    if (page >= info.totalPages || backAcrossBlock) dest.page = Number.MAX_SAFE_INTEGER;
    move(dest);
  }

  function jump(id: string) {
    const at = blockForChapter(blocks, id);
    if (at >= 0) move({ index: at, chapter: id });
  }

  function progress(): Partial<Book> {
    const anchor = blocks[index]?.pieces[0];
    if (!anchor) return {};
    return {
      lastReadChapterId: visibleId || anchor.chapter.id,
      lastReadPage: info.currentPage,
      lastReadPosition: { chapterId: anchor.chapter.id, offset: anchor.start, page: localPage.current }
    };
  }
  return { container, mounted, first, onScroll, jump, seek, progress, ...info };
}
