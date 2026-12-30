import React, { useState, useRef, useMemo } from 'react';
import { useReaderWindow } from './useReaderWindow';
import { Book, Chapter } from '../../types';
import {
  ChevronLeft,
  Download,
  Edit3,
  List,
  Minus,
  Plus,
  Moon,
  Sun,
  Type,
  ArrowUpDown,
  ArrowLeftRight,
  X,
  BookOpen,
  ChevronDown
} from 'lucide-react';
import { exportToZip, exportBookToTxt } from '../../lib/export';
import { ReaderSettings } from './types';
import { useHardwareBack } from '../../hooks/useHardwareBack';

interface BookReaderViewProps {
  activeBook: Book;
  readerSettings: ReaderSettings;
  setReaderSettings: (val: ReaderSettings | ((prev: ReaderSettings) => ReaderSettings)) => void;
  visibleChapterId: string | null;
  setVisibleChapterId: (id: string | null) => void;
  onClose: () => void;
  onEditChapter: (chapterId: string) => void;
  onUpdateBook: (updates: Partial<Book>, isReadAction?: boolean) => void;
}

export function BookReaderView({
  activeBook,
  readerSettings,
  setReaderSettings,
  visibleChapterId,
  setVisibleChapterId,
  onClose,
  onEditChapter,
  onUpdateBook
}: BookReaderViewProps) {
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [isReaderSettingsOpen, setIsReaderSettingsOpen] = useState(false);
  const [isChapterDrawerOpen, setIsChapterDrawerOpen] = useState(false);
  const { container: overviewScrollRef, mounted, first, onScroll, jump, seek, progress,
    currentPage, totalPages, estimated } =
    useReaderWindow(activeBook, readerSettings, visibleChapterId, setVisibleChapterId);

  const handleClose = () => {
    onUpdateBook(progress(), true);
    onClose();
  };
  useHardwareBack(true, handleClose);
  useHardwareBack(isChapterDrawerOpen, () => {
    setIsChapterDrawerOpen(false);
  });

  useHardwareBack(isReaderSettingsOpen && !isChapterDrawerOpen, () => {
    setIsReaderSettingsOpen(false);
  });

  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const isSwipingRef = useRef(false);

  const isDark = readerSettings.theme === 'dark';
  const baseBgColor = 'bg-paper';
  const navBgColor = 'bg-surface';
  const textColor = 'text-gray-800';
  const mutedTextColor = 'text-gray-500';
  const borderColor = 'border-gray-200';

  const turnPage = (delta: number) => {
    const page = currentPage + delta;
    if (page >= 1 && page <= totalPages) seek(page);
  };
  // Group chapters by volume for the directory drawer
  const volumeChunks = useMemo(() => {
    const chunks: { volume: Chapter | null; chapters: Chapter[] }[] = [];
    let currentChunk: { volume: Chapter | null; chapters: Chapter[] } = { volume: null, chapters: [] };

    activeBook.chapters.forEach(item => {
      if (item.isVolume) {
        if (currentChunk.volume !== null || currentChunk.chapters.length > 0) {
          chunks.push(currentChunk);
        }
        currentChunk = { volume: item, chapters: [] };
      } else {
        currentChunk.chapters.push(item);
      }
    });

    if (currentChunk.volume !== null || currentChunk.chapters.length > 0) {
      chunks.push(currentChunk);
    }
    return chunks;
  }, [activeBook.chapters]);

  const actualChapterCount = useMemo(() => {
    return activeBook.chapters.filter(c => !c.isVolume).length;
  }, [activeBook.chapters]);

  const jumpToChapter = (chapterId: string) => {
    setIsChapterDrawerOpen(false);
    setIsReaderSettingsOpen(false);
    jump(chapterId);
  };
  return (
    <div data-reader-theme={isDark ? 'dark' : 'light'} className={`reader flex flex-col h-full ${baseBgColor} relative transition-colors duration-300`}>
      {/* Reader Top Nav (Hidden unless settings open) */}
      <div
        aria-hidden={!isReaderSettingsOpen} inert={!isReaderSettingsOpen}
        className={`reader-top absolute top-0 w-full ${navBgColor} border-b ${borderColor} flex justify-between items-center z-[20] transition-transform duration-300 ${
          isReaderSettingsOpen ? 'translate-y-0 shadow-md' : '-translate-y-full'
        }`}
      >
        <button title="退出阅读" onClick={handleClose} className={`p-4 ${mutedTextColor} hover:text-gray-800`}>
          <ChevronLeft size={24} />
        </button>
        <h1 className={`text-sm font-medium ${textColor} truncate px-2`}>
          {activeBook.title}
        </h1>
        <div className="flex px-2">
          <div className="relative">
            <button
              aria-label="导出作品" onClick={() => setShowExportMenu(!showExportMenu)}
              className={`p-3 ${mutedTextColor} hover:text-gray-800 rounded-full`}
            >
              <Download size={20} />
            </button>
            {showExportMenu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowExportMenu(false)}></div>
                <div className="absolute right-0 mt-2 bg-surface rounded-xl shadow-lg border border-gray-100 py-2 min-w-[140px] z-50">
                  <button
                    onClick={() => {
                      setShowExportMenu(false);
                      exportToZip({ books: [activeBook] });
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    导出为 ZIP
                  </button>
                  <button
                    onClick={() => {
                      setShowExportMenu(false);
                      exportBookToTxt(activeBook);
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    导出全本 (TXT)
                  </button>
                </div>
              </>
            )}
          </div>
          <button
            onClick={() => {
              setIsChapterDrawerOpen(true);
              setIsReaderSettingsOpen(false);
            }}
            className={`p-3 ${mutedTextColor} hover:text-gray-800 rounded-full`}
            title="章节目录"
          >
            <List size={20} />
          </button>
          <button
            aria-label="编辑当前章节"
            onClick={() => {
              const targetChapterId = activeBook.chapters.find(c => c.id === visibleChapterId && !c.isVolume)?.id
                || activeBook.chapters.find(c => !c.isVolume)?.id;
              if (targetChapterId) {
                onUpdateBook(progress(), true);
                onEditChapter(targetChapterId);
              }
            }}
            className={`p-3 ${mutedTextColor} hover:text-gray-800 rounded-full`}
          >
            <Edit3 size={20} />
          </button>
        </div>
      </div>

      {/* Reader Core columns container */}
      <div
        ref={overviewScrollRef}
        className={`flex-1 reader-text hide-scrollbar ${
          readerSettings.mode === 'v-scroll'
            ? 'overflow-y-auto touch-pan-y'
            : 'overflow-hidden touch-pan-y'
        }`}
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none', overflowAnchor: 'none' }}
        onClick={e => {
          if (isSwipingRef.current) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - rect.left;
          if (readerSettings.mode === 'v-scroll') {
            setIsReaderSettingsOpen(!isReaderSettingsOpen);
            return;
          }
          if (x < rect.width * 0.3) turnPage(-1);
          else if (x > rect.width * 0.7) turnPage(1);
          else setIsReaderSettingsOpen(!isReaderSettingsOpen);
        }}
        onTouchStart={e => {
          isSwipingRef.current = false;
          touchStartRef.current = {
            x: e.touches[0].clientX,
            y: e.touches[0].clientY,
            time: Date.now()
          };
        }}
        onTouchEnd={e => {
          if (!touchStartRef.current) return;
          if (readerSettings.mode === 'v-scroll') return;
          const endX = e.changedTouches[0].clientX;
          const endY = e.changedTouches[0].clientY;
          const diffX = touchStartRef.current.x - endX;
          const diffY = touchStartRef.current.y - endY;
          const diffTime = Date.now() - touchStartRef.current.time;
          if (Math.abs(diffX) > 40 && Math.abs(diffX) > Math.abs(diffY) && diffTime < 500) {
            isSwipingRef.current = true;
            if (diffX > 0) turnPage(1);
            else turnPage(-1);
            setTimeout(() => {
              isSwipingRef.current = false;
            }, 100);
          }
        }}
        onScroll={onScroll}
      >
        {!mounted.length && <div className="text-center text-gray-400 py-10">暂无章节</div>}
        {mounted.map((block, i) => (
          <section
            key={first + i}
            data-reader-block={first + i}
            style={{
              ...(readerSettings.mode === 'v-scroll'
                ? { padding: '20px', maxWidth: '800px', margin: '0 auto' }
                : { columnWidth: '100vw', columnGap: '40px', columnFill: 'auto',
                    height: '100%', padding: '40px 20px' }),
              boxSizing: 'border-box', overflowWrap: 'anywhere',
              fontSize: readerSettings.fontSize, lineHeight: 1.8,
              color: isDark ? '#d1d5db' : '#374151'
            }}
          >
            {block.pieces.map(({ chapter, start, end }) => (
              <div key={chapter.id + ':' + start}
                data-chapter-id={chapter.isVolume ? undefined : chapter.id}
                className={end === chapter.content.length ? 'mb-12' : ''}>
                {!start && <h2 className={`font-bold mb-6 mt-4 ${textColor}`}
                  style={{ fontSize: readerSettings.fontSize * 1.5, lineHeight: 1.4, breakAfter: 'avoid' }}>
                  {chapter.title}
                </h2>}
                <div className="whitespace-pre-wrap text-justify">{chapter.content.slice(start, end)}</div>
              </div>
            ))}
          </section>
        ))}
      </div>
      {/* Page indicator */}
      <div className="reader-progress absolute bottom-4 right-4 text-xs text-gray-500 z-[4] font-medium pointer-events-none">
        {estimated ? '约 ' : ''}{currentPage} / {totalPages}
      </div>

      {/* Reader Bottom Nav Settings */}
      <div
        aria-hidden={!isReaderSettingsOpen} inert={!isReaderSettingsOpen}
        className={`absolute bottom-0 w-full ${navBgColor} border-t ${borderColor} flex flex-col z-[20] transition-transform duration-300 ${
          isReaderSettingsOpen
            ? 'translate-y-0 shadow-[0_-4px_10px_rgba(0,0,0,0.05)]'
            : 'translate-y-full'
        }`}
      >
        <div className="reader-tools">
          <div className="flex items-center gap-6">
            <Type size={18} className={mutedTextColor} />
            <div className="flex-1 flex items-center justify-between gap-4">
              <button aria-label="减小字号"
                onClick={() =>
                  setReaderSettings(prev => ({
                    ...prev,
                    fontSize: Math.max(12, prev.fontSize - 2)
                  }))
                }
                className={`p-2 rounded-full border ${borderColor} ${textColor} hover:bg-gray-100`}
              >
                <Minus size={18} />
              </button>
              <span className={`text-base font-medium ${textColor}`}>
                {readerSettings.fontSize}
              </span>
              <button aria-label="增大字号"
                onClick={() =>
                  setReaderSettings(prev => ({
                    ...prev,
                    fontSize: Math.min(30, prev.fontSize + 2)
                  }))
                }
                className={`p-2 rounded-full border ${borderColor} ${textColor} hover:bg-gray-100`}
              >
                <Plus size={18} />
              </button>
            </div>
          </div>
          <div className="flex items-center gap-6">
            {isDark ? (
              <Moon size={18} className={mutedTextColor} />
            ) : (
              <Sun size={18} className={mutedTextColor} />
            )}
            <div className="flex-1 flex gap-4">
              <button
                onClick={() => setReaderSettings(prev => ({ ...prev, theme: 'light' }))}
                aria-pressed={!isDark} className="reader-option"
              >
                浅色
              </button>
              <button
                onClick={() => setReaderSettings(prev => ({ ...prev, theme: 'dark' }))}
                aria-pressed={isDark} className="reader-option"
              >
                深色
              </button>
            </div>
          </div>
          <div className="flex items-center gap-6">
            <ArrowUpDown size={18} className={mutedTextColor} />
            <div className="flex-1 flex gap-4">
              <button
                onClick={() => setReaderSettings(prev => ({ ...prev, mode: 'v-scroll' }))}
                aria-pressed={readerSettings.mode === 'v-scroll'} className="reader-option"
              >
                <ArrowUpDown size={16} /> 上下连贯滚动
              </button>
              <button
                onClick={() => setReaderSettings(prev => ({ ...prev, mode: 'h-flip' }))}
                aria-pressed={readerSettings.mode !== 'v-scroll'} className="reader-option"
              >
                <ArrowLeftRight size={16} /> 左右直接翻页
              </button>
            </div>
          </div>

          {/* Progress Slider */}
          <div className="pt-2 border-t border-gray-100">
            <div className="flex items-center gap-4 py-2">
              <span className={`text-xs ${mutedTextColor} w-8 text-right`}>{currentPage}</span>
              <input
                type="range"
                min="1"
                max={totalPages}
                aria-label="阅读进度"
                value={currentPage}
                onChange={e => seek(Number(e.target.value))}
                className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-brand-600"
              />
              <span className={`text-xs ${mutedTextColor} w-8`}>{totalPages}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Dedicated Right-Side Chapter Directory Drawer */}
      {isChapterDrawerOpen && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/50 z-50 animate-in fade-in duration-200"
            onClick={() => setIsChapterDrawerOpen(false)}
          />

          {/* Drawer Panel */}
          <div
            className={`absolute top-0 right-0 bottom-0 w-[85%] max-w-sm ${navBgColor} shadow-2xl z-50 flex flex-col animate-in slide-in-from-right duration-200 border-l ${borderColor}`}
          >
            {/* Drawer Header */}
            <div className={`flex items-center justify-between px-4 py-3.5 border-b ${borderColor}`}>
              <div className="flex items-center gap-2">
                <BookOpen size={18} className="text-brand-600" />
                <h3 className={`text-base font-bold ${textColor}`}>章节目录</h3>
                <span className="text-xs px-2 py-0.5 rounded-full bg-brand-50 text-brand-600 font-medium">
                  共 {actualChapterCount} 章
                </span>
              </div>
              <button
                onClick={() => setIsChapterDrawerOpen(false)}
                className={`p-2 rounded-full ${mutedTextColor} hover:text-gray-800 hover:bg-gray-100 transition-colors`}
                title="关闭目录"
              >
                <X size={20} />
              </button>
            </div>

            {/* Chapter List */}
            <div className="flex-1 overflow-y-auto px-2 py-3 space-y-3">
              {actualChapterCount === 0 ? (
                <div className={`text-center py-12 text-sm ${mutedTextColor}`}>暂无章节</div>
              ) : (
                volumeChunks.map((chunk, chunkIdx) => (
                  <div key={chunk.volume ? chunk.volume.id : `chunk-${chunkIdx}`} className="space-y-1">
                    {chunk.volume ? (
                      <details open className="group">
                        <summary className={`flex items-center justify-between px-3 py-2 rounded-lg cursor-pointer list-none select-none hover:bg-gray-100/50 ${textColor}`}>
                          <div className="flex items-center gap-2">
                            <ChevronDown
                              size={16}
                              className={`${mutedTextColor} transition-transform group-open:rotate-180`}
                            />
                            <span className="font-bold text-sm">{chunk.volume.title}</span>
                          </div>
                          <span className={`text-xs ${mutedTextColor}`}>
                            {chunk.chapters.length} 章
                          </span>
                        </summary>
                        <div className="pl-3 pr-1 pt-1 space-y-1">
                          {chunk.chapters.map((chapter, idx) => {
                            const isCurrent = visibleChapterId === chapter.id;
                            return (
                              <button
                                key={chapter.id}
                                onClick={() => jumpToChapter(chapter.id)}
                                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm transition-all flex items-center justify-between gap-2 ${
                                  isCurrent
                                    ? 'bg-brand-50 text-brand-600 font-semibold border-l-4 border-brand-600'
                                    : `${textColor} hover:bg-gray-100`
                                }`}
                              >
                                <span className="truncate flex-1">
                                  <span className={`text-xs mr-2 font-mono ${mutedTextColor}`}>
                                    {String(idx + 1).padStart(2, '0')}
                                  </span>
                                  {chapter.title || '无标题章节'}
                                </span>
                                {isCurrent ? (
                                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-brand-100 text-brand-700 shrink-0">
                                    阅读中
                                  </span>
                                ) : (
                                  <span className={`text-xs shrink-0 ${mutedTextColor}`}>
                                    {chapter.wordCount || 0}字
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </details>
                    ) : (
                      <div className="space-y-1">
                        {chunk.chapters.map((chapter, idx) => {
                          const isCurrent = visibleChapterId === chapter.id;
                          return (
                            <button
                              key={chapter.id}
                              onClick={() => jumpToChapter(chapter.id)}
                              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm transition-all flex items-center justify-between gap-2 ${
                                isCurrent
                                  ? 'bg-brand-50 text-brand-600 font-semibold border-l-4 border-brand-600'
                                  : `${textColor} hover:bg-gray-100`
                              }`}
                            >
                              <span className="truncate flex-1">
                                <span className={`text-xs mr-2 font-mono ${mutedTextColor}`}>
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                {chapter.title || '无标题章节'}
                              </span>
                              {isCurrent ? (
                                <span className="text-[11px] px-1.5 py-0.5 rounded bg-brand-100 text-brand-700 shrink-0">
                                  阅读中
                                </span>
                              ) : (
                                <span className={`text-xs shrink-0 ${mutedTextColor}`}>
                                  {chapter.wordCount || 0}字
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
