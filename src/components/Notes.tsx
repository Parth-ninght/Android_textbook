import React, { useState, useEffect } from 'react';
import { useHardwareBack } from '../hooks/useHardwareBack';
import { useLocalStorage } from '../store';
import { Note, AppSettings } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { ArrowUpDown, CheckCircle2, CheckSquare, ChevronDown, Circle, FileText, Folder } from 'lucide-react';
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
import { LibraryPage } from './LibraryPage';
import { EntryToolbar, FolderSelect, SelectionActions } from './entries/EntryControls';
import { MarkdownViewer, RichEditor } from './entries/Editors';
import { MarkdownToolbar } from './MarkdownToolbar';

const sortLabels = { custom: '自定义排序', newest: '最新修改', oldest: '最早修改' } as const;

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
  folderName?: string;
  onClick: () => void;
  onLongPress: () => void;
  isSelectMode: boolean;
  isSelected: boolean;
}

function SortableNoteItem({ note, folderName, onClick, onLongPress, isSelectMode, isSelected, sortMode }: SortableNoteItemProps & { sortMode: string }) {
  const preview = React.useMemo(() => stripMarkdown(note.content), [note.content]);
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: note.id });
  const style = { transform: CSS.Transform.toString(transform), transition };

  const longPressProps = useLongPress(onLongPress, onClick);

  // If custom sort mode and not in select mode, we apply drag listeners to the whole item
  const dragListeners = (sortMode === 'custom' && !isSelectMode) ? listeners : {};

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...dragListeners}
      className="entry-card note-card" data-selected={isSelected} aria-pressed={isSelectMode ? isSelected : undefined}
      onKeyDown={event => {
        if (event.key === 'Enter' || (event.key === ' ' && (!listeners || isSelectMode || sortMode !== 'custom'))) {
          event.preventDefault();
          onClick();
        } else {
          dragListeners?.onKeyDown?.(event);
        }
      }}>
      {isSelectMode && (
        <div className="p-1 text-brand-600 cursor-pointer active:scale-90 transition-transform" onClick={onClick}>
          {isSelected ? <CheckCircle2 size={20} /> : <Circle size={20} className="text-gray-300" />}
        </div>
      )}
      <div {...longPressProps} className="note-body flex-1 min-w-0 cursor-pointer select-none">
        {!isSelectMode && <span className="note-symbol"><FileText size={19} /></span>}
        <h3 className="font-semibold truncate">{note.title || '无标题'}</h3>
        <p className="text-gray-600 text-sm leading-6 line-clamp-2">{preview || '暂无正文'}</p>
        <div className="note-meta">
          {folderName && <span><Folder size={13} /><span className="truncate">{folderName}</span></span>}
          <time className="tabular-nums">{format(note.updatedAt, 'yyyy-MM-dd HH:mm')}</time>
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
  const folderNames = React.useMemo(() => new Map(folders.map(f => [f.id, f.name])), [folders]);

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
      <div className="entry-editor" data-section="notes">
        <EntryToolbar kind="记事" mode={viewMode} setMode={setViewMode}
          onExit={handleExitNote} onAction={handleEditorAction} onDelete={() => deleteNote(activeNote.id)} />
        <div className="writing-paper">
          <div className="entry-meta">
            <FolderSelect folders={folders} value={activeNote.folderId}
              onChange={folderId => updateNote(activeNote.id, { folderId })} />
            <time>{format(activeNote.updatedAt, 'yyyy年M月d日 HH:mm')}</time>
          </div>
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
               placeholder="开始记录…"
               className="flex-1"
            />
          )}
          {viewMode === 'raw' && (
            <DebouncedTextarea
              ref={textareaRef}
              key={`raw-content-${activeNote.id}`}
              placeholder="用 Markdown 记录…"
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
    <>
      <LibraryPage section="notes" count={displayedNotes.length} inFolder={!!activeFolderId}
        onCreate={createNote} onSettings={onOpenSettings}
        selection={isSelectMode && <SelectionActions count={count} onDelete={handleBatchDelete}
          onExport={handleExport} onCancel={cancelSelection} />}
        filters={<FolderBar controls={folderControls} onCreate={openFolderModal} />}
        actions={
          <>
            <label className="sort-select" title="记事排序">
              <ArrowUpDown size={18} />
              <span>{sortLabels[sortMode]}</span>
              <select aria-label="记事排序" value={sortMode} onChange={e => setSortMode(e.target.value as typeof sortMode)}>
                {Object.entries(sortLabels).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              <ChevronDown size={15} />
            </label>
            <button onClick={() => startSelection()} aria-label="批量管理" title="批量管理">
              <CheckSquare size={19} /><span>多选</span>
            </button>
          </>
        }>
        <EntryList key={activeFolderId} items={displayedNotes} sensors={sensors} onDragEnd={handleDragEnd}>
            {rows => (
              <div className="space-y-3">
                {rows.map(note => (
                  <SortableNoteItem
                    key={note.id}
                    note={note}
                    folderName={!activeFolderId ? folderNames.get(note.folderId) : undefined}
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
      </LibraryPage>
      <FolderDialog controls={folderControls} />
    </>
  );
}
