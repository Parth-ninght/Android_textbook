import React, { useMemo, useState } from 'react';
import { Book, Chapter } from '../../types';
import {
  ArrowDownAZ,
  ArrowUpZA,
  CheckSquare,
  FolderPlus,
  MoreHorizontal,
  Plus,
  Search,
  Upload,
  X
} from 'lucide-react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy
} from '@dnd-kit/sortable';
import { SortableChapterItem } from './SortableChapterItem';

interface BookDetailChaptersTabProps {
  activeBook: Book;
  onCreateVolume: (bookId: string) => void;
  onCreateChapter: (bookId: string) => void;
  onUpdateChapter: (bookId: string, chapterId: string, updates: Partial<Chapter>) => void;
  onDeleteChapter: (bookId: string, chapterId: string) => void;
  onDeleteSelectedChapters: (selectedIds: string[]) => void;
  onSelectChapter: (id: string) => void;
  onUpdateBook: (updates: Partial<Book>) => void;
  handleImportFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleImportSingleChapter: (e: React.ChangeEvent<HTMLInputElement>) => void;
  setBooks: React.Dispatch<React.SetStateAction<Book[]>>;
  chapterListScrollRef?: React.RefObject<HTMLDivElement>;
  scrollPosRef?: React.MutableRefObject<Record<string, number>>;
}

export function BookDetailChaptersTab({
  activeBook,
  onCreateVolume,
  onCreateChapter,
  onUpdateChapter,
  onDeleteChapter,
  onDeleteSelectedChapters,
  onSelectChapter,
  onUpdateBook,
  handleImportFile,
  handleImportSingleChapter,
  setBooks,
  chapterListScrollRef,
  scrollPosRef
}: BookDetailChaptersTabProps) {
  const [chapterToDelete, setChapterToDelete] = useState<string | null>(null);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [showChapterMenu, setShowChapterMenu] = useState(false);
  const [isChapterSelectMode, setIsChapterSelectMode] = useState(false);
  const [selectedChapterIds, setSelectedChapterIds] = useState<string[]>([]);
  const [showVolumeSelectModal, setShowVolumeSelectModal] = useState(false);
  const [chapterSearchQuery, setChapterSearchQuery] = useState('');
  const [chapterSortOrder, setChapterSortOrder] = useState<'asc' | 'desc'>('asc');
  const [collapsedVolumes, setCollapsedVolumes] = useState<Set<string>>(new Set());

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const toggleVolume = (volumeId: string) => {
    setCollapsedVolumes(prev => {
      const next = new Set(prev);
      if (next.has(volumeId)) next.delete(volumeId);
      else next.add(volumeId);
      return next;
    });
  };

  const toggleChapterSelection = (id: string) => {
    setSelectedChapterIds(prev =>
      prev.includes(id) ? prev.filter(cId => cId !== id) : [...prev, id]
    );
  };

  const handleMoveToVolume = (volumeId: string) => {
    if (!activeBook) return;
    setBooks(prev =>
      prev.map(b => {
        if (b.id !== activeBook.id) return b;
        const chaptersToMove = b.chapters.filter(c => selectedChapterIds.includes(c.id));
        const remainingChapters = b.chapters.filter(c => !selectedChapterIds.includes(c.id));
        const volIndex = remainingChapters.findIndex(c => c.id === volumeId);
        if (volIndex === -1) return b;

        const newChapters = [...remainingChapters];
        newChapters.splice(volIndex + 1, 0, ...chaptersToMove);
        return { ...b, chapters: newChapters };
      })
    );
    setIsChapterSelectMode(false);
    setSelectedChapterIds([]);
    setShowVolumeSelectModal(false);
  };

  const handleChapterDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!activeBook) return;
    if (over && active.id !== over.id) {
      const oldIndex = activeBook.chapters.findIndex(c => c.id === active.id);
      const newIndex = activeBook.chapters.findIndex(c => c.id === over.id);
      const newChapters = arrayMove(activeBook.chapters, oldIndex, newIndex);
      onUpdateBook({ chapters: newChapters });
    }
  };

  // Number chapters and count volume contents once, even for filtered or reversed lists.
  const { visibleChapters, numbers, counts } = useMemo(() => {
    const numbers = new Map<string, number>();
    const counts = new Map<string, number>();
    const visibleChapters: Chapter[] = [];
    let volume = '';
    let number = 0;
    for (const chapter of activeBook.chapters) {
      if (chapter.isVolume) volume = chapter.id;
      else {
        numbers.set(chapter.id, number++);
        counts.set(volume, (counts.get(volume) || 0) + 1);
        if (collapsedVolumes.has(volume)) continue;
      }
      visibleChapters.push(chapter);
    }
    return { visibleChapters, numbers, counts };
  }, [activeBook.chapters, collapsedVolumes]);
  const [limit, setLimit] = useState(() => Math.max(80,
    Math.ceil((scrollPosRef?.current[activeBook.id] || 0) / 48) + 40));
  let displayChapters = [...visibleChapters];
  if (chapterSearchQuery) {
    displayChapters = displayChapters.filter(c =>
      c.title.toLowerCase().includes(chapterSearchQuery.toLowerCase())
    );
  } else if (chapterSortOrder === 'desc') {
    displayChapters = [...displayChapters].reverse();
  }

  const isDndEnabled = !chapterSearchQuery && chapterSortOrder === 'asc';
  const volumes = activeBook.chapters.filter(c => c.isVolume);
  const rows = displayChapters.slice(0, limit);
  const selected = new Set(selectedChapterIds);
  const items = rows.map(chapter => (
    <SortableChapterItem
      key={chapter.id}
      chapter={chapter}
      index={numbers.get(chapter.id) ?? -1}
      onClick={() => {
        if (chapter.isVolume) return;
        if (isChapterSelectMode) toggleChapterSelection(chapter.id);
        else onSelectChapter(chapter.id);
      }}
      onTitleChange={val => onUpdateChapter(activeBook.id, chapter.id, { title: val })}
      onDelete={() => setChapterToDelete(chapter.id)}
      isDraggable={isDndEnabled}
      isSelectMode={isChapterSelectMode}
      isSelected={selected.has(chapter.id)}
      isCollapsed={collapsedVolumes.has(chapter.id)}
      onToggleCollapse={() => toggleVolume(chapter.id)}
      itemCount={counts.get(chapter.id) ?? 0}
    />
  ));

  return (
    <div className="flex-1 flex flex-col min-h-0 relative overflow-hidden">
      <div className="writer-list-heading">
        <h2 className="font-bold text-gray-700">章节列表</h2>
        <div className="flex items-center gap-2 relative">
          {isChapterSelectMode ? (
            <button
              onClick={() => {
                setIsChapterSelectMode(false);
                setSelectedChapterIds([]);
              }}
              className="text-gray-500 hover:text-gray-700 text-sm font-medium px-3 py-1.5 rounded-lg border border-gray-200 bg-surface"
            >
              取消选择
            </button>
          ) : (
            <>
              <button
                onClick={() => onCreateVolume(activeBook.id)}
                className="text-gray-500 hover:text-brand-600 text-sm font-medium flex items-center gap-1 bg-surface px-2 py-1.5 rounded-lg border border-gray-200"
              >
                <FolderPlus size={16} /> 新建分卷
              </button>
              <button
                onClick={() => onCreateChapter(activeBook.id)}
                className="text-brand-600 hover:bg-brand-50 text-sm font-medium flex items-center gap-1 bg-surface px-2 py-1.5 rounded-lg border border-brand-200"
              >
                <Plus size={16} /> 新建章节
              </button>
              <button
                aria-label="更多章节操作" aria-expanded={showChapterMenu}
                onClick={() => setShowChapterMenu(!showChapterMenu)}
                className="text-gray-500 hover:text-brand-600 text-sm font-medium p-1.5 border border-gray-200 rounded-lg bg-surface"
              >
                <MoreHorizontal size={16} />
              </button>

              {showChapterMenu && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setShowChapterMenu(false)}
                  ></div>
                  <div className="absolute top-full right-0 mt-2 bg-surface rounded-xl shadow-lg border border-gray-100 py-2 min-w-[140px] z-50">
                    <button
                      onClick={() => {
                        setIsChapterSelectMode(true);
                        setShowChapterMenu(false);
                      }}
                      className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                    >
                      <CheckSquare size={16} className="text-gray-400" /> 批量管理
                    </button>
                    <label className="w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2 cursor-pointer">
                      <Upload size={16} className="text-gray-400" /> 导入拆分
                      <input
                        type="file"
                        accept=".txt"
                        className="hidden"
                        onChange={e => {
                          handleImportFile(e);
                          setShowChapterMenu(false);
                        }}
                      />
                    </label>
                    <label className="w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2 cursor-pointer">
                      <Upload size={16} className="text-gray-400" /> 导入单章
                      <input
                        type="file"
                        accept=".txt"
                        className="hidden"
                        onChange={e => {
                          handleImportSingleChapter(e);
                          setShowChapterMenu(false);
                        }}
                      />
                    </label>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* Chapter Search & Sort Bar */}
      <div className="flex items-center gap-2 mb-3 shrink-0">
        <div className="search-field">
          <Search size={16} className="text-gray-400" />
          <input
            type="text"
            placeholder="搜索章节..."
            value={chapterSearchQuery}
            onChange={e => setChapterSearchQuery(e.target.value)}
            className="flex-1 bg-transparent border-none outline-none ml-2 text-sm text-gray-800"
            disabled={isChapterSelectMode}
          />
          {chapterSearchQuery && !isChapterSelectMode && (
            <button
              aria-label="清空章节搜索" onClick={() => setChapterSearchQuery('')}
              className="text-gray-400 hover:text-gray-600"
            >
              <X size={14} />
            </button>
          )}
        </div>
        {!isChapterSelectMode && (
          <button
            aria-label={chapterSortOrder === 'asc' ? '切换为倒序' : '切换为正序'}
            onClick={() => setChapterSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'))}
            className="p-3 border border-gray-200 rounded-xl bg-surface text-gray-600 hover:text-brand-600 hover:border-brand-200 transition-colors"
          >
            {chapterSortOrder === 'asc' ? <ArrowDownAZ size={18} /> : <ArrowUpZA size={18} />}
          </button>
        )}
      </div>

      {/* Scrollable Chapter List */}
      <div
        ref={chapterListScrollRef}
        onScroll={e => {
          if (scrollPosRef) {
            scrollPosRef.current[activeBook.id] = e.currentTarget.scrollTop;
          }
          const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
          if (limit < displayChapters.length && scrollHeight - scrollTop - clientHeight < 400) {
            setLimit(limit + 80);
          }
        }}
        className="flex-1 overflow-y-auto min-h-0 space-y-2 pb-24"
      >
        {displayChapters.length === 0 ? (
          <div className="text-center text-gray-400 py-10">{chapterSearchQuery ? '未找到章节' : '暂无章节，点击「新建章节」开始写作。'}</div>
        ) : isDndEnabled ? (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleChapterDragEnd}
          >
            <SortableContext
              items={rows.map(c => c.id)}
              strategy={verticalListSortingStrategy}
            >
              {items}
            </SortableContext>
          </DndContext>
        ) : items}
        {limit < displayChapters.length && (
          <button className="w-full p-3 text-sm text-brand-600" onClick={() => setLimit(limit + 80)}>
            显示更多章节
          </button>
        )}
      </div>

      {/* Select Mode Action Bar */}
      {isChapterSelectMode && (
        <div className="absolute bottom-4 left-0 right-0 bg-surface border border-brand-100 shadow-xl rounded-2xl p-3 flex gap-3 z-20 animate-in slide-in-from-bottom flex-wrap">
          <button
            onClick={() => {
              if (
                selectedChapterIds.length === activeBook.chapters.filter(c => !c.isVolume).length
              )
                setSelectedChapterIds([]);
              else
                setSelectedChapterIds(
                  activeBook.chapters.filter(c => !c.isVolume).map(c => c.id)
                );
            }}
            className="px-4 py-2 text-sm font-medium text-brand-700 bg-brand-50 rounded-lg hover:bg-brand-100 flex-1 whitespace-nowrap"
          >
            全选/取消
          </button>
          <button
            onClick={() => {
              if (selectedChapterIds.length === 0) return;
              setShowVolumeSelectModal(true);
            }}
            disabled={selectedChapterIds.length === 0}
            className={`px-4 py-2 text-sm font-medium text-white bg-action rounded-lg hover:bg-action flex-1 whitespace-nowrap ${
              selectedChapterIds.length === 0 ? 'opacity-50 cursor-not-allowed' : ''
            }`}
          >
            移至分卷
          </button>
          <button
            onClick={() => setShowBatchDeleteConfirm(true)}
            disabled={selectedChapterIds.length === 0}
            className={`px-4 py-2 text-sm font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 flex-1 whitespace-nowrap ${
              selectedChapterIds.length === 0 ? 'opacity-50 cursor-not-allowed' : ''
            }`}
          >
            删除
          </button>
        </div>
      )}

      {/* Volume Selection Modal */}
      {showVolumeSelectModal && (
        <div className="fixed inset-0 bg-black/50 z-[100] flex justify-center items-end sm:items-center p-4">
          <div className="bg-surface rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl p-6 relative">
            <button
              aria-label="关闭分卷选择" onClick={() => setShowVolumeSelectModal(false)}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"
            >
              <X size={20} />
            </button>
            <h2 className="text-lg font-bold text-gray-800 mb-4">选择目标分卷</h2>
            <div className="max-h-64 overflow-y-auto space-y-2 mb-6">
              {volumes.length === 0 && (
                <p className="text-sm text-gray-500 py-4 text-center">暂无分卷，请先创建分卷</p>
              )}
              {volumes.map(vol => (
                <button
                  key={vol.id}
                  onClick={() => handleMoveToVolume(vol.id)}
                  className="w-full text-left p-3 border border-gray-200 rounded-xl hover:bg-brand-50 hover:border-brand-200 text-sm font-medium text-gray-700 transition-colors"
                >
                  {vol.title}
                </button>
              ))}
            </div>
            <button
              onClick={() => setShowVolumeSelectModal(false)}
              className="w-full py-3 bg-gray-100 rounded-xl text-gray-600 font-medium text-sm"
            >
              取消
            </button>
          </div>
        </div>
      )}

      {/* Delete Single Chapter Modal */}
      {chapterToDelete && (
        <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4">
          <div className="bg-surface rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl p-6 animate-in fade-in zoom-in-95">
            <h2 className="text-lg font-bold text-gray-800 mb-2">删除章节</h2>
            <p className="text-gray-500 mb-6">确定要删除该章节吗？此操作不可恢复。</p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setChapterToDelete(null)}
                className="px-4 py-2 text-gray-500 hover:bg-gray-100 rounded-lg"
              >
                取消
              </button>
              <button
                onClick={() => {
                  onDeleteChapter(activeBook.id, chapterToDelete);
                  setChapterToDelete(null);
                }}
                className="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600"
              >
                删除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Delete Chapters Modal */}
      {showBatchDeleteConfirm && (
        <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4">
          <div className="bg-surface rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl p-6 animate-in fade-in zoom-in-95">
            <h2 className="text-lg font-bold text-gray-800 mb-2">批量删除</h2>
            <p className="text-gray-500 mb-6">
              确定要删除选中的 {selectedChapterIds.length} 个章节吗？此操作不可恢复。
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowBatchDeleteConfirm(false)}
                className="px-4 py-2 text-gray-500 hover:bg-gray-100 rounded-lg"
              >
                取消
              </button>
              <button
                onClick={() => {
                  onDeleteSelectedChapters(selectedChapterIds);
                  setSelectedChapterIds([]);
                  setIsChapterSelectMode(false);
                  setShowBatchDeleteConfirm(false);
                }}
                className="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600"
              >
                批量删除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
