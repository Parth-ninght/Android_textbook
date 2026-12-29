import React, { useState, useEffect } from 'react';
import { useHardwareBack } from '../hooks/useHardwareBack';
import { useLocalStorage } from '../store';
import { Note, AppSettings } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { Plus, ChevronLeft, Trash2, FolderPlus, X, CheckCircle2, Circle, Download, ArrowUpDown, CheckSquare, Undo, Redo, Settings } from 'lucide-react';
import { format } from 'date-fns';
import { KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useLongPress } from '../hooks/useLongPress';
import { bringToFront } from '../lib/entries';
import { useEntryList } from './entries/useEntryList';
import { FolderBar, FolderDialog } from './entries/Folders';
import { StorageStatusView, useTabReady } from './StorageStatusView';
import { EntryList } from './entries/EntryList';
import { DebouncedInput, DebouncedTextarea } from './DebouncedInputs';
import { stripMarkdown } from '../lib/utils';
import { Eye, Code, AlignLeft } from 'lucide-react';
import { MarkdownViewer, RichEditor } from './entries/Editors';
import { MarkdownToolbar } from './MarkdownToolbar';

interface NotesProps {
  setIsEditing: (val: boolean) => void;
  settings: AppSettings;
  onOpenSettings: () => void;
  isActiveTab?: boolean;
  onReady?: () => void;
}

interface SortableNoteItemProps {
  key?: React.Key;
  note: Note;
  onClick: () => void;
  onLongPress: () => void;
  isSelectMode: boolean;
  isSelected: boolean;
}

function SortableNoteItem({ note, onClick, onLongPress, isSelectMode, isSelected, sortMode }: SortableNoteItemProps & { sortMode: string }) {
  const preview = React.useMemo(() => stripMarkdown(note.content), [note.content]);
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: note.id });
  const style = { transform: CSS.Transform.toString(transform), transition };

  const longPressProps = useLongPress(onLongPress, onClick);

  // If custom sort mode and not in select mode, we apply drag listeners to the whole item
  const dragListeners = (sortMode === 'custom' && !isSelectMode) ? listeners : {};

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...dragListeners} className={`bg-white p-4 rounded-xl shadow-sm border flex gap-2 items-center group ${isSelected ? 'border-indigo-500 bg-indigo-50/30' : 'border-gray-100'}`}>
      {isSelectMode && (
        <div className="p-1 text-indigo-600 cursor-pointer active:scale-90 transition-transform" onClick={onClick}>
          {isSelected ? <CheckCircle2 size={20} /> : <Circle size={20} className="text-gray-300" />}
        </div>
      )}
      <div {...longPressProps} className="flex-1 cursor-pointer overflow-hidden select-none active:opacity-60 transition-opacity">
        <h3 className="font-semibold text-gray-800 truncate">{note.title || '无标题'}</h3>
        <p className="text-gray-500 text-sm mt-1 line-clamp-2">{preview || '空空如也'}</p>
        <div className="text-xs text-gray-400 mt-3">
          {format(note.updatedAt, 'yyyy-MM-dd HH:mm')}
        </div>
      </div>
    </div>
  );
}

export default function Notes({ setIsEditing, settings, onOpenSettings, isActiveTab = true, onReady }: NotesProps) {
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [sortMode, setSortMode] = useLocalStorage<'custom' | 'newest' | 'oldest'>('app_notes_sort', 'custom');
  const {
    items: notes, setItems: setNotes, displayed: displayedNotes, folders, status, handleDragEnd,
    isSelectMode, selectedIds, count, handleExport, handleBatchDelete, cancelSelection,
    startSelection, toggleSelection, activeFolderId, folderControls, openFolderModal,
  } = useEntryList('note', isActiveTab, sortMode);

  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const richEditorRef = React.useRef<HTMLDivElement>(null);

  // viewMode: 'rich' (default), 'raw' (pure editor), 'preview' (read-only)
  const [viewMode, setViewMode] = useLocalStorage<'rich' | 'raw' | 'preview'>('app_notes_viewMode', 'rich');

  const activeNote = notes.find(n => n.id === activeNoteId);

  const handleEditorAction = (command: string) => {
    if (viewMode === 'raw' && textareaRef.current) {
        textareaRef.current.focus();
        document.execCommand(command);
    } else if (viewMode === 'rich' && richEditorRef.current) {
        richEditorRef.current.focus();
        document.execCommand(command);
    }
  };

  const handleExitNote = () => {
    setActiveNoteId(null);
  };

  useHardwareBack(isActiveTab && activeNoteId !== null, handleExitNote);
  useEffect(() => {
    if (isActiveTab) {
      setIsEditing(activeNoteId !== null);
    }
  }, [activeNoteId, setIsEditing, isActiveTab]);

  const previousId = React.useRef<string | null>(null);
  useEffect(() => {
    const closed = previousId.current;
    previousId.current = activeNoteId;
    if (closed && !activeNoteId) {
      setNotes(prev => {
        const note = prev.find(n => n.id === closed);
        return note && !note.title.trim() && !note.content.trim() ? prev.filter(n => n.id !== closed) : prev;
      });
    }
  }, [activeNoteId, setNotes]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const createNote = () => {
    const now = Date.now();
    const newNote: Note = {
      id: uuidv4(),
      folderId: activeFolderId,
      title: '',
      content: '',
      updatedAt: now,
      order: now,
    };
    setNotes([...notes, newNote]);
    setActiveNoteId(newNote.id);
  };

  const updateNote = (id: string, updates: Partial<Note>) => {
    const shouldBringToFront = settings.bringToFrontOnEdit !== false;
    const now = Date.now();
    setNotes(prev => {
      const maxOrder = prev.reduce((max, n) => Math.max(max, n.order ?? 0, n.updatedAt ?? 0), 0);
      const nextOrder = shouldBringToFront ? Math.max(now, maxOrder + 1) : undefined;
      return prev.map(n => {
        if (n.id === id) {
          return {
            ...n,
            ...updates,
            updatedAt: now,
            order: nextOrder ?? (n.order ?? n.updatedAt ?? now)
          };
        }
        return n;
      });
    });
  };

  const deleteNote = (id: string) => {
    setNotes(notes.filter(n => n.id !== id));
    setActiveNoteId(null);
  };

  useTabReady(status, onReady);
  if (status === 'loading') return null;
  if (status === 'error') return <StorageStatusView status={status} />;

  if (activeNoteId && activeNote) {
    return (
      <div className="flex flex-col h-full bg-white">
        <div className="flex items-center justify-between p-4 border-b">
          <button aria-label="返回列表" onClick={handleExitNote} className="p-2 -ml-2 text-gray-600">
            <ChevronLeft size={24} />
          </button>
          <div className="flex items-center gap-2">
            {viewMode !== 'preview' && (
              <>
                <button onClick={() => handleEditorAction('undo')} className="p-2 text-gray-400 hover:text-indigo-600 transition-colors rounded" title="撤销">
                  <Undo size={20} />
                </button>
                <button onClick={() => handleEditorAction('redo')} className="p-2 text-gray-400 hover:text-indigo-600 transition-colors rounded" title="重做">
                  <Redo size={20} />
                </button>
              </>
            )}

            <div className="flex bg-gray-100 rounded-lg p-1 ml-1 overflow-hidden">
               <button
                  onClick={() => setViewMode('rich')}
                  className={`p-1.5 rounded-md transition-colors ${viewMode === 'rich' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
                  title="修饰模式 (MD)"
               >
                 <AlignLeft size={16} />
               </button>
               <button
                  onClick={() => setViewMode('raw')}
                  className={`p-1.5 rounded-md transition-colors ${viewMode === 'raw' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
                  title="纯编辑模式 (源码)"
               >
                 <Code size={16} />
               </button>
               <button
                  onClick={() => setViewMode('preview')}
                  className={`p-1.5 rounded-md transition-colors ${viewMode === 'preview' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
                  title="预览模式"
               >
                 <Eye size={16} />
               </button>
            </div>

            <select
              value={activeNote.folderId || ''}
              onChange={(e) => updateNote(activeNote.id, { folderId: e.target.value || null })}
              className="text-sm text-gray-500 bg-transparent outline-none border-none"
            >
              <option value="">无文件夹</option>
              {folders.map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
            <button onClick={() => deleteNote(activeNote.id)} className="p-2 -mr-2 text-red-500">
              <Trash2 size={20} />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4 flex flex-col">
          <DebouncedInput
            key={`title-${activeNote.id}`}
            type="text"
            placeholder="标题"
            defaultValue={activeNote.title}
            onChange={value => updateNote(activeNote.id, { title: value })}
            className="text-2xl font-bold border-none outline-none mb-4 placeholder-gray-300"
          />
          {viewMode === 'preview' && (
            <MarkdownViewer
               content={activeNote.content}
               onContentChange={content => updateNote(activeNote.id, { content })}
               className="flex-1 w-full"
            />
          )}
          {viewMode === 'rich' && (
            <RichEditor
               editorRef={richEditorRef}
               key={`rich-content-${activeNote.id}`}
               value={activeNote.content}
               onChange={value => updateNote(activeNote.id, { content: value })}
               placeholder="在此处进行极速排版编辑..."
               className="flex-1"
            />
          )}
          {viewMode === 'raw' && (
            <DebouncedTextarea
              ref={textareaRef}
              key={`raw-content-${activeNote.id}`}
              placeholder="开始记录原始 Markdown..."
              defaultValue={activeNote.content}
              onChange={value => updateNote(activeNote.id, { content: value })}
              className="flex-1 w-full resize-none border-none outline-none text-gray-700 leading-relaxed placeholder-gray-300 font-mono text-sm"
            />
          )}
        </div>
        {viewMode !== 'preview' && <MarkdownToolbar textareaRef={textareaRef} richEditorRef={richEditorRef} viewMode={viewMode} />}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-gray-50 relative">
      <div className="p-4 bg-white border-b flex justify-between items-center sticky top-0 z-10">
        <h1 className="text-xl font-bold text-gray-800">
          {isSelectMode ? `已选择 ${count} 项` : '记事本'}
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
              <button disabled={!count} onClick={handleExport} className="p-2 text-indigo-600 hover:bg-indigo-50 rounded-full flex items-center gap-1 text-sm font-medium">
                <Download size={20} />
                导出
              </button>
              <button onClick={cancelSelection} className="p-2 text-gray-500 hover:bg-gray-100 rounded-full">
                <X size={20} />
              </button>
            </>
          ) : (
            <>
              <div className="relative group">
                <button className="p-2 text-gray-500 hover:text-indigo-600 rounded-full flex items-center">
                  <ArrowUpDown size={20} />
                </button>
                <div className="absolute right-0 mt-2 w-32 bg-white rounded-lg shadow-lg border border-gray-100 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50">
                  <div className="py-1">
                    <button onClick={() => setSortMode('custom')} className={`w-full text-left px-4 py-2 text-sm ${sortMode === 'custom' ? 'text-indigo-600 bg-indigo-50' : 'text-gray-700 hover:bg-gray-50'}`}>自定义排序</button>
                    <button onClick={() => setSortMode('newest')} className={`w-full text-left px-4 py-2 text-sm ${sortMode === 'newest' ? 'text-indigo-600 bg-indigo-50' : 'text-gray-700 hover:bg-gray-50'}`}>最新修改</button>
                    <button onClick={() => setSortMode('oldest')} className={`w-full text-left px-4 py-2 text-sm ${sortMode === 'oldest' ? 'text-indigo-600 bg-indigo-50' : 'text-gray-700 hover:bg-gray-50'}`}>最早修改</button>
                  </div>
                </div>
              </div>
              <button onClick={() => startSelection()} className="p-2 text-gray-500 hover:text-indigo-600 rounded-full">
                <CheckSquare size={20} />
              </button>
              <button aria-label="新建文件夹" onClick={openFolderModal} className="p-2 text-gray-500 hover:text-indigo-600 rounded-full">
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
        {displayedNotes.length === 0 ? (
          <div className="text-center text-gray-400 mt-20">暂无记事，点击右下角新建</div>
        ) : (
          <EntryList key={activeFolderId} items={displayedNotes} sensors={sensors} onDragEnd={handleDragEnd}>
            {rows => (
              <div className="space-y-3">
                {rows.map(note => (
                  <SortableNoteItem
                    key={note.id}
                    note={note}
                    isSelectMode={isSelectMode}
                    isSelected={selectedIds.has(note.id)}
                    onLongPress={() => startSelection(note.id)}
                    onClick={() => {
                      if (isSelectMode) toggleSelection(note.id);
                      else {
                        setActiveNoteId(note.id);
                        if (settings.bringToFrontOnRead !== false) setNotes(prev => bringToFront(prev, note.id));
                      }
                    }}
                    sortMode={sortMode}
                  />
                ))}
              </div>
            )}
          </EntryList>
        )}
      </div>

      {/* Floating Action Button */}
      {!isSelectMode && (
        <button
          aria-label="新建记事" onClick={createNote}
          className="absolute right-4 bottom-6 p-4 bg-indigo-600 text-white rounded-full shadow-lg hover:bg-indigo-700 hover:shadow-xl transition-all active:scale-95 z-50 pointer-events-auto"
        >
          <Plus size={24} />
        </button>
      )}

      <FolderDialog controls={folderControls} />
    </div>
  );
}
