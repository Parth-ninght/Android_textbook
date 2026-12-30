import { format, isValid } from 'date-fns';
import { Book } from '../../types';
import { useLongPress } from '../../hooks/useLongPress';
import { CheckCircle2, Circle } from 'lucide-react';

interface BookItemProps {
  book: Book;
  isSelectMode: boolean;
  isSelected: boolean;
  onLongPress: () => void;
  onClick: () => void;
}

export function BookItem({ book, isSelectMode, isSelected, onLongPress, onClick }: BookItemProps) {
  const longPressProps = useLongPress(onLongPress, onClick);
  const latestChapter = [...(book.chapters || [])]
    .filter(c => !c.isVolume)
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];

  return (
    <div
      {...longPressProps}
      className="entry-card shelf-book"
      data-selected={isSelectMode && isSelected}
      tabIndex={0} role="button"
      aria-pressed={isSelectMode ? isSelected : undefined}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); }
      }}
    >
      {isSelectMode && (
        <div className="absolute top-2 right-2 z-20 bg-surface rounded-full">
          {isSelected ? (
            <CheckCircle2 size={24} className="text-brand-600" />
          ) : (
            <Circle size={24} className="text-gray-300" />
          )}
        </div>
      )}
      <div className="book-cover" aria-hidden="true">
        {book.coverImage ? (
          <img src={book.coverImage} alt="Cover" className="w-full h-full object-cover" />
        ) : (
          <h3 className="line-clamp-3">
            {book.title}
          </h3>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <h3 className="font-bold text-lg truncate mb-1">{book.title}</h3>
        <p className="text-sm text-gray-500 line-clamp-1">
          {latestChapter ? latestChapter.title : '暂无章节'}
        </p>
        {isValid(book.updatedAt) && <time className="block text-xs text-gray-500 mt-4">
          {format(book.updatedAt, 'yyyy-MM-dd HH:mm')}
        </time>}
      </div>
    </div>
  );
}
