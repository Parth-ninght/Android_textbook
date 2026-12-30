import React, { useState, useEffect } from 'react';
import { useHardwareBack } from '../hooks/useHardwareBack';
import { useLocalStorage } from '../store';
import { Diary, AppSettings } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { Sun, CloudRain, Smile, Frown, Laugh, Meh, Angry, Cloud, Snowflake, Wind, GripVertical, CheckCircle2, Circle, CheckSquare } from 'lucide-react';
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
import { LibraryPage } from './LibraryPage';
import { EntryToolbar, FolderSelect, SelectionActions } from './entries/EntryControls';
import { stripMarkdown } from '../lib/utils';

const monthOf = (date: string) => date.slice(0, 4) + '年' + date.slice(5, 7) + '月';
const moodNames: Record<string, string> = { smile: '愉快', laugh: '开心', meh: '平静', frown: '难过', angry: '生气' };
const weatherNames: Record<string, string> = { sun: '晴', cloud: '多云', rain: '雨', snow: '雪', wind: '风' };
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
    <div ref={setNodeRef} style={style} className="entry-card diary-card" data-selected={isSelected}>
      {!isSelectMode && (
        <div {...attributes} {...listeners} aria-label="拖动调整顺序" className="diary-grip order-last touch-none cursor-grab active:cursor-grabbing text-gray-500">
          <GripVertical size={20} />
        </div>
      )}
      {isSelectMode && (
        <div className="p-1 text-brand-600 cursor-pointer active:scale-90 transition-transform" onClick={onClick}>
          {isSelected ? <CheckCircle2 size={20} /> : <Circle size={20} className="text-gray-300" />}
        </div>
      )}
      <div {...longPressProps} role="button" tabIndex={0} aria-pressed={isSelectMode ? isSelected : undefined} onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onClick(); }
      }} className="flex-1 cursor-pointer overflow-hidden select-none flex gap-4 items-center">
        <div className="day-stamp">
          <time dateTime={diary.date} aria-label={diary.date}>{diary.date.slice(8, 10)}</time>
          <div className="flex gap-2">
            <span role="img" aria-label={moodNames[diary.mood]} title={moodNames[diary.mood]}>{getMoodIcon(diary.mood, 16, 'text-current')}</span>
            <span role="img" aria-label={weatherNames[diary.weather]} title={weatherNames[diary.weather]}>{getWeatherIcon(diary.weather, 16, 'text-current')}</span>
          </div>
        </div>
        <div className="min-w-0">
          {diary.syncConflict && <span className="text-xs text-amber-700">冲突副本</span>}
          <p className="text-gray-700 text-[15px] line-clamp-3 leading-7">{preview || '暂无正文'}</p>
        </div>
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
      <div className="entry-editor" data-section="diary">
        <EntryToolbar kind="日记" mode={viewMode} setMode={setViewMode}
          onExit={handleExitDiary} onAction={handleEditorAction} onDelete={() => deleteDiary(activeDiary.id)} />
        <div className="writing-paper">
          <div className="entry-meta">
            <FolderSelect folders={folders} value={activeDiary.folderId}
              onChange={folderId => updateDiary(activeDiary.id, { folderId })} />
            <div className="flex">
              <button title="切换心情" onClick={() => updateDiary(activeDiary.id, { mood: getNextItem(activeDiary.mood, MOODS) })}>
                {getMoodIcon(activeDiary.mood, 21)}{moodNames[activeDiary.mood] || '心情'}
              </button>
              <button title="切换天气" onClick={() => updateDiary(activeDiary.id, { weather: getNextItem(activeDiary.weather, WEATHERS) })}>
                {getWeatherIcon(activeDiary.weather, 21)}{weatherNames[activeDiary.weather] || '天气'}
              </button>
            </div>
          </div>
          <h2 className="diary-date">{monthOf(activeDiary.date)}{activeDiary.date.slice(8, 10)}日</h2>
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
               placeholder="今天发生了什么？"
               className="flex-1"
            />
          )}
          {viewMode === 'raw' && (
            <DebouncedTextarea
              ref={textareaRef}
              key={`raw-content-${activeDiary.id}`}
              placeholder="用 Markdown 记录…"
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
    <>
      <LibraryPage section="diary" count={displayedDiaries.length} inFolder={!!activeFolderId}
        onCreate={createDiary} onSettings={onOpenSettings}
        selection={isSelectMode && <SelectionActions count={count} onDelete={handleBatchDelete}
          onExport={handleExport} onCancel={cancelSelection} />}
        filters={<FolderBar controls={folderControls} onCreate={openFolderModal} />}
        actions={
          <>
            <button onClick={() => startSelection()} aria-label="批量管理" title="批量管理">
              <CheckSquare size={19} /><span>多选</span>
            </button>
          </>
        }>
        <EntryList key={activeFolderId} items={monthOrder} sensors={sensors} onDragEnd={handleDragEnd}>
            {rows => [...diaryMonths(rows)].map(([month, monthDiaries]) => (
                <div key={month} className="month-group">
                  <h2>{monthOf(month)}</h2>
                  <div className="space-y-3">
                    {monthDiaries.map(diary => (
                      <div key={diary.id}>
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
      </LibraryPage>
      <FolderDialog controls={folderControls} />
    </>
  );
}
