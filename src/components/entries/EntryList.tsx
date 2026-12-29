import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DndContext, closestCenter, type DndContextProps } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';

const PAGE_SIZE = 12;

// Only mount drag sensors and parse Markdown for the first screen plus a
// buffer. The parent keeps the full list for reorder, selection and export.
export function EntryList<T extends { id: string }>({
  items, sensors, onDragEnd, children,
}: Pick<DndContextProps, 'sensors' | 'onDragEnd'> & {
  items: T[];
  children: (rows: T[]) => ReactNode;
}) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const more = useRef<HTMLButtonElement>(null);
  const rows = useMemo(() => items.slice(0, limit), [items, limit]);
  const hasMore = limit < items.length;

  useEffect(() => {
    const button = more.current;
    if (!button || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        setLimit(limit + PAGE_SIZE);
      }
    }, { root: button.parentElement, rootMargin: '0px 0px 480px' });
    observer.observe(button);
    return () => observer.disconnect();
  }, [limit, hasMore]);

  return (
    <>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={rows} strategy={verticalListSortingStrategy}>
          {children(rows)}
        </SortableContext>
      </DndContext>
      {hasMore && (
        <button ref={more} className="w-full py-3 text-sm text-gray-500"
          onClick={() => setLimit(limit + PAGE_SIZE)}>显示更多</button>
      )}
    </>
  );
}
