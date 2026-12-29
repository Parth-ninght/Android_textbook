import React, { useState, useEffect } from 'react';
import { useHardwareBack } from '../hooks/useHardwareBack';
import { useLocalStorage } from '../store';
import { Diary, AppSettings } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { Plus, ChevronLeft, Trash2, Sun, CloudRain, Smile, Frown, Laugh, Meh, Angry, Cloud, Snowflake, Wind, FolderPlus, GripVertical, CheckCircle2, Circle, Download, X, Undo, Redo, Settings } from 'lucide-react';
import { format } from 'date-fns';
import { KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useLongPress } from '../hooks/useLongPress';
import { bringToFront, diaryMonths } from '../lib/entries';
import { useEntryList } from './entries/useEntryList';
import { FolderBar, FolderDialog } from './entries/Folders';
import { StorageStatusView, useTabReady } from './StorageStatusView';
import { EntryList } from './entries/EntryList';
import { DebouncedTextarea } from './DebouncedInputs';
import { MarkdownToolbar } from './MarkdownToolbar';
import { MarkdownViewer, RichEditor } from './entries/Editors';
import { Eye, Code, AlignLeft } from 'lucide-react';
import { stripMarkdown } from '../lib/utils';

const monthOf = (date: string) => date.slice(0, 4) + '年' + date.slice(5, 7) + '月';
const MOODS = ['smile', 'laugh', 'meh', 'frown', 'angry'];
const WEATHERS = ['sun', 'cloud', 'rain', 'snow', 'wind'];

const getNextItem = (current: string, items: string[]) => items[(items.indexOf(current) + 1) % items.length] || items[0];

const getMoodIcon = (mood: string, size = 16, className = "") => {
  switch(mood) {
    case 'smile': return <Smile size={size} className={className || "text-orange-400"} />;
    case 'laugh': return <Laugh size={size} className={className || "text-yellow-500"} />;
    case 'meh': return <Meh size={size} className={className || "text-gray-400"} />;
    case 'frown': return <Frown size={size} className={className || "text-blue-400"} />;
    case 'angry': return <Angry size={size} className={className || "text-red-500"} />;
    default: return <Smile size={size} className={className || "text-orange-400"} />;
  }
};

const getWeatherIcon = (weather: string, size = 16, className = "") => {
  switch(weather) {
    case 'sun': return <Sun size={size} className={className || "text-red-400"} />;
    case 'cloud': return <Cloud size={size} className={className || "text-gray-400"} />;
    case 'rain': return <CloudRain size={size} className={className || "text-blue-400"} />;
    case 'snow': return <Snowflake size={size} className={className || "text-teal-300"} />;
    case 'wind': return <Wind size={size} className={className || "text-cyan-500"} />;
    default: return <Sun size={size} className={className || "text-red-400"} />;
  }
};

interface DiaryProps {
  setIsEditing: (val: boolean) => void;
  settings: AppSettings;
  onOpenSettings: () => void;
  isActiveTab?: boolean;
  onReady?: () => void;
}

interface SortableDiaryItemProps {
  key?: React.Key;
  diary: Diary;
  onClick: () => void;
  onLongPress: () => void;
  isSelectMode: boolean;
  isSelected: boolean;
}

function SortableDiaryItem({ diary, onClick, onLongPress, isSelectMode, isSelected }: SortableDiaryItemProps) {
  const preview = React.useMemo(() => stripMarkdown(diary.content), [diary.content]);
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: diary.id });
  const style = { transform: CSS.Transform.toString(transform), transition };

  const longPressProps = useLongPress(onLongPress, onClick);

  return (
    <div ref={setNodeRef} style={style} className={`relative bg-white p-4 rounded-xl shadow-sm border flex gap-2 items-center group ${isSelected ? 'border-orange-500 bg-orange-50/30' : 'border-orange-50'}`}>
      {!isSelectMode && (
        <div {...attributes} {...listeners} className="cursor-grab active:cursor-grabbing p-1 text-orange-200 hover:text-orange-400">
          <GripVertical size={20} />
        </div>
      )}
      {isSelectMode && (
        <div className="p-1 text-orange-500 cursor-pointer active:scale-90 transition-transform" onClick={onClick}>
          {isSelected ? <CheckCircle2 size={20} /> : <Circle size={20} className="text-gray-300" />}
        </div>
      )}
      <div {...longPressProps} className="flex-1 cursor-pointer overflow-hidden select-none active:opacity-60 transition-opacity">
        <div className="flex justify-between items-start mb-2">
          <span className="font-bold text-xl text-gray-800 font-serif">{diary.date.slice(8, 10)}</span>
          <div className="flex gap-2 text-gray-400">
            {diary.syncConflict && <span className="text-xs text-amber-700">冲突副本</span>}
            {getMoodIcon(diary.mood, 16, "text-gray-400")}
            {getWeatherIcon(diary.weather, 16, "text-gray-400")}
          </div>
        </div>
        <p className="text-gray-600 text-sm line-clamp-3 leading-relaxed font-serif">{preview || '...'}</p>
      </div>
    </div>
  );
}

export default function DiaryTab({ setIsEditing, settings, onOpenSettings, isActiveTab = true, onReady }: DiaryProps) {
  const [activeDiaryId, setActiveDiaryId] = useState<string | null>(null);
  const {
    items: diaries, setItems: setDiaries, displayed: displayedDiaries, folders, status, handleDragEnd,
    isSelectMode, selectedIds, count, handleExport, handleBatchDelete, cancelSelection,
    startSelection, toggleSelection, activeFolderId, folderControls, openFolderModal,
  } = useEntryList('diary', isActiveTab);
  const monthOrder = React.useMemo(() => [...diaryMonths(displayedDiaries).values()].flat(), [displayedDiaries]);

  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const richEditorRef = React.useRef<HTMLDivElement>(null);

  // viewMode: 'rich' (default), 'raw' (pure editor), 'preview' (read-only)
  const [viewMode, setViewMode] = useLocalStorage<'rich' | 'raw' | 'preview'>('app_diary_viewMode', 'rich');

  const activeDiary = diaries.find(d => d.id === activeDiaryId);

  const handleEditorAction = (command: string) => {
    if (viewMode === 'raw' && textareaRef.current) {
        textareaRef.current.focus();
        document.execCommand(command);
    } else if (viewMode === 'rich' && richEditorRef.current) {
        richEditorRef.current.focus();
        document.execCommand(command);
    }
  };

  const handleExitDiary = () => {
    setActiveDiaryId(null);
  };

  useHardwareBack(isActiveTab && activeDiaryId !== null, handleExitDiary);
  useEffect(() => {
    if (isActiveTab) {
      setIsEditing(activeDiaryId !== null);
    }
  }, [activeDiaryId, setIsEditing, isActiveTab]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const createDiary = () => {
    const now = Date.now();
    const newDiary: Diary = {
      id: uuidv4(),
      folderId: activeFolderId,
      date: format(new Date(), 'yyyy-MM-dd'),
      content: '',
      mood: 'smile',
      weather: 'sun',
      updatedAt: now,
      order: now,
    };
    setDiaries([...diaries, newDiary]);
    setActiveDiaryId(newDiary.id);
  };

  const updateDiary = (id: string, updates: Partial<Diary>) => {
    const shouldBringToFront = settings.bringToFrontOnEdit !== false;
    const now = Date.now();
    setDiaries(prev => prev.map(d => {
      if (d.id === id) {
        return {
          ...d,
          ...updates,
          updatedAt: now,
          order: shouldBringToFront ? now : (d.order ?? d.updatedAt ?? now)
        };
      }
      return d;
    }));
  };

  const deleteDiary = (id: string) => {
    setDiaries(diaries.filter(d => d.id !== id));
    setActiveDiaryId(null);
  };

  useTabReady(status, onReady);
  if (status === 'loading') return null;
  if (status === 'error') return <StorageStatusView status={status} />;

  if (activeDiaryId && activeDiary) {
    return (
      <div className="flex flex-col h-full bg-[#fdfbf7]">
        <div className="flex items-center justify-between p-4 border-b border-orange-100 bg-white">
          <button aria-label="返回列表" onClick={handleExitDiary} className="p-2 -ml-2 text-gray-600">
            <ChevronLeft size={24} />
          </button>
          <div className="flex items-center gap-2">
            <select
              value={activeDiary.folderId || ''}
              onChange={(e) => updateDiary(activeDiary.id, { folderId: e.target.value || null })}
              className="text-sm text-gray-500 bg-transparent outline-none border-none"
            >
              <option value="">无文件夹</option>
              {folders.map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
            <div className="flex bg-gray-100/50 rounded-lg p-1 overflow-hidden ml-2">
               <button
                  onClick={() => setViewMode('rich')}
                  className={`p-1.5 rounded-md transition-colors ${viewMode === 'rich' ? 'bg-white text-orange-500 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
                  title="修饰模式"
               >
                 <AlignLeft size={16} />
               </button>
               <button
                  onClick={() => setViewMode('raw')}
                  className={`p-1.5 rounded-md transition-colors ${viewMode === 'raw' ? 'bg-white text-orange-500 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
                  title="纯编辑模式"
               >
                 <Code size={16} />
               </button>
               <button
                  onClick={() => setViewMode('preview')}
                  className={`p-1.5 rounded-md transition-colors ${viewMode === 'preview' ? 'bg-white text-orange-500 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
                  title="预览模式"
               >
                 <Eye size={16} />
               </button>
            </div>
          </div>
          <div className="flex items-center gap-3 text-gray-400">
            {viewMode !== 'preview' && (
              <>
                <button onClick={() => handleEditorAction('undo')} className="transition-colors hover:text-orange-500 rounded" title="撤销">
                  <Undo size={18} />
                </button>
                <button onClick={() => handleEditorAction('redo')} className="transition-colors hover:text-orange-500 rounded" title="重做">
                  <Redo size={18} />
                </button>
              </>
            )}
            <button onClick={() => updateDiary(activeDiary.id, { mood: getNextItem(activeDiary.mood, MOODS) })}>
              {getMoodIcon(activeDiary.mood, 20)}
            </button>
            <button onClick={() => updateDiary(activeDiary.id, { weather: getNextItem(activeDiary.weather, WEATHERS) })}>
              {getWeatherIcon(activeDiary.weather, 20)}
            </button>
            <button onClick={() => deleteDiary(activeDiary.id)} className="text-red-400 hover:text-red-500">
              <Trash2 size={18} />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-6 flex flex-col">
          <div className="text-center mb-6">
            <h2 className="text-2xl font-serif text-gray-800">{activeDiary.date.slice(8, 10)}</h2>
            <p className="text-sm text-gray-500">{monthOf(activeDiary.date)}</p>
          </div>
          {viewMode === 'preview' && (
            <MarkdownViewer
               content={activeDiary.content}
               onContentChange={content => updateDiary(activeDiary.id, { content })}
               className="flex-1 w-full"
            />
          )}
          {viewMode === 'rich' && (
            <RichEditor
               editorRef={richEditorRef}
               key={`rich-content-${activeDiary.id}`}
               value={activeDiary.content}
               onChange={value => updateDiary(activeDiary.id, { content: value })}
               placeholder="今天发生了什么？(极速排版编辑模式)"
               className="flex-1"
            />
          )}
          {viewMode === 'raw' && (
            <DebouncedTextarea
              ref={textareaRef}
              key={`raw-content-${activeDiary.id}`}
              placeholder="开始记录原始 Markdown..."
              defaultValue={activeDiary.content}
              onChange={value => updateDiary(activeDiary.id, { content: value })}
              className="flex-1 w-full resize-none border-none outline-none bg-transparent text-gray-800 leading-loose placeholder-gray-300 font-mono text-sm"
            />
          )}
        </div>
        {viewMode !== 'preview' && <MarkdownToolbar textareaRef={textareaRef} richEditorRef={richEditorRef} viewMode={viewMode} />}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-[#fdfbf7] relative">
      <div className="p-4 bg-white border-b border-orange-100 flex justify-between items-center sticky top-0 z-10">
        <h1 className="text-xl font-bold text-gray-800 font-serif">
          {isSelectMode ? `已选择 ${count} 项` : '岁月拾遗'}
        </h1>
        <div className="flex gap-2">
          {isSelectMode ? (
            <>
              <button
                onClick={handleBatchDelete}
                disabled={count === 0}
                className="p-2 text-red-600 hover:bg-red-50 rounded-full flex items-center gap-1 text-sm font-medium disabled:opacity-40"
                title="批量删除"
              >
                <Trash2 size={20} />
                删除
              </button>
              <button disabled={!count} onClick={handleExport} className="p-2 text-orange-600 hover:bg-orange-50 rounded-full flex items-center gap-1 text-sm font-medium">
                <Download size={20} />
                导出
              </button>
              <button onClick={cancelSelection} className="p-2 text-gray-500 hover:bg-gray-100 rounded-full">
                <X size={20} />
              </button>
            </>
          ) : (
            <>
              <button aria-label="新建文件夹" onClick={openFolderModal} className="p-2 text-gray-500 hover:text-orange-600 rounded-full">
                <FolderPlus size={20} />
              </button>
              <button aria-label="设置" onClick={onOpenSettings} className="p-2 text-gray-500 hover:text-gray-800 rounded-full">
                <Settings size={20} />
              </button>
            </>
          )}
        </div>
      </div>

      <FolderBar controls={folderControls} />

      <div className="flex-1 overflow-y-auto p-4">
        {displayedDiaries.length === 0 ? (
          <div className="text-center text-gray-400 mt-20 font-serif">写下第一篇日记吧</div>
        ) : (
          <EntryList key={activeFolderId} items={monthOrder} sensors={sensors} onDragEnd={handleDragEnd}>
            {rows => [...diaryMonths(rows)].map(([month, monthDiaries]) => (
                <div key={month} className="mb-8">
                  <h2 className="text-lg font-bold text-gray-700 mb-4 font-serif sticky top-0 bg-[#fdfbf7] py-2 z-0">{monthOf(month)}</h2>
                  <div className="space-y-4 border-l-2 border-orange-200 ml-3 pl-6 relative">
                    {monthDiaries.map(diary => (
                      <div key={diary.id} className="relative">
                        <div className="absolute -left-[33px] top-4 w-4 h-4 rounded-full bg-orange-400 border-4 border-[#fdfbf7] z-10" />
                        <SortableDiaryItem
                          diary={diary}
                          isSelectMode={isSelectMode}
                          isSelected={selectedIds.has(diary.id)}
                          onLongPress={() => startSelection(diary.id)}
                          onClick={() => {
                            if (isSelectMode) toggleSelection(diary.id);
                            else {
                              setActiveDiaryId(diary.id);
                              if (settings.bringToFrontOnRead !== false) setDiaries(prev => bringToFront(prev, diary.id));
                            }
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
          </EntryList>
        )}
      </div>

      {/* Floating Action Button */}
      {!isSelectMode && (
        <button
          aria-label="新建日记" onClick={createDiary}
          className="absolute right-4 bottom-6 p-4 bg-orange-500 text-white rounded-full shadow-lg hover:bg-orange-600 hover:shadow-xl transition-all active:scale-95 z-50 pointer-events-auto"
        >
          <Plus size={24} />
        </button>
      )}

      <FolderDialog controls={folderControls} />
    </div>
  );
}
