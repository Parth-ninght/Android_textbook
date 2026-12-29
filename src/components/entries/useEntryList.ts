import { useEffect, useMemo, useState } from 'react';
import type { DragEndEvent } from '@dnd-kit/core';
import { v4 as uuid } from 'uuid';
import { useLocalStorage } from '../../store';
import { useHardwareBack } from '../../hooks/useHardwareBack';
import { exportToZip } from '../../lib/export';
import { removeSelection, reorderEntries, visibleEntries, type SortMode } from '../../lib/entries';
import type { Note, Diary, Folder } from '../../types';

function toggle(ids: Set<string>, id: string) {
  const next = new Set(ids);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

export function useEntryList<K extends 'note' | 'diary'>(type: K, active: boolean, sortMode: SortMode = 'custom') {
  type Entry = K extends 'note' ? Note : Diary;
  const [items, setItems, itemStatus] = useLocalStorage<Entry[]>(type === 'note' ? 'app_notes' : 'app_diaries', []);
  const [folders, setFolders, folderStatus] = useLocalStorage<Folder[]>('app_' + type + '_folders', []);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set<string>());
  const [selectedFolders, setSelectedFolders] = useState(new Set<string>());
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [folderToDelete, setFolderToDelete] = useState<string | null>(null);
  const status = itemStatus === 'ready' ? folderStatus : itemStatus;
  const count = selectedIds.size + selectedFolders.size;

  // A sync on another tab can remove the selected folder.
  useEffect(() => {
    if (status === 'ready' && activeFolderId && !folders.some(f => f.id === activeFolderId)) {
      setActiveFolderId(null);
    }
  }, [activeFolderId, folders, status]);

  const displayed = useMemo(() => visibleEntries(items, activeFolderId, sortMode), [items, activeFolderId, sortMode]);
  const handleDragEnd = ({ active: moved, over }: DragEndEvent) => {
    if (over && moved.id !== over.id && !isSelectMode && sortMode === 'custom') {
      setItems(prev => reorderEntries(prev, displayed, String(moved.id), String(over.id)));
    }
  };

  function cancelSelection() {
    setSelectedIds(new Set());
    setSelectedFolders(new Set());
    setIsSelectMode(false);
  }

  useHardwareBack(active && activeFolderId !== null, () => setActiveFolderId(null));
  useHardwareBack(active && isSelectMode, cancelSelection);
  useHardwareBack(active && showFolderModal, () => setShowFolderModal(false));
  useHardwareBack(active && folderToDelete !== null, () => setFolderToDelete(null));

  function createFolder(name: string) {
    if (!name.trim()) return;
    const folder = { id: uuid(), name: name.trim(), type, order: Date.now() };
    setFolders(prev => [...prev, folder]);
    setShowFolderModal(false);
  }

  function remove(ids: Set<string>, folderIds: Set<string>) {
    if (folderIds.size) setFolders(prev => prev.filter(f => !folderIds.has(f.id)));
    setItems(prev => removeSelection(prev, ids, folderIds));
  }

  function handleBatchDelete() {
    if (count && window.confirm('确定要删除选中的 ' + count + ' 个项目吗？此操作无法撤销。')) {
      remove(selectedIds, selectedFolders);
      cancelSelection();
    }
  }

  function handleExport() {
    if (!count) return;
    const selected = items.filter(item => selectedIds.has(item.id) || selectedFolders.has(item.folderId));
    const included = new Set(selected.map(item => item.folderId));
    const groups = folders.filter(f => selectedFolders.has(f.id) || included.has(f.id));
    exportToZip(type === 'note'
      ? { notes: selected as Note[], noteFolders: groups }
      : { diaries: selected as Diary[], diaryFolders: groups });
    cancelSelection();
  }

  return {
    items, setItems, folders, status, displayed, handleDragEnd, activeFolderId,
    count, selectedIds, isSelectMode, cancelSelection, handleBatchDelete, handleExport,
    startSelection(id?: string) {
      if (isSelectMode) return;
      setIsSelectMode(true);
      if (id) setSelectedIds(new Set([id]));
    },
    toggleSelection: (id: string) => setSelectedIds(prev => toggle(prev, id)),
    openFolderModal: () => setShowFolderModal(true),
    folderControls: {
      type, folders, activeFolderId, selectedFolders, isSelectMode, showFolderModal, folderToDelete,
      createFolder,
      cancelCreate: () => setShowFolderModal(false),
      cancelDelete: () => setFolderToDelete(null),
      deleteFolder() {
        if (folderToDelete) remove(new Set(), new Set([folderToDelete]));
        setFolderToDelete(null);
      },
      openFolder(id: string | null) {
        if (!isSelectMode) setActiveFolderId(id);
        else if (id) setSelectedFolders(prev => toggle(prev, id));
      },
      selectFolder(id: string) {
        if (isSelectMode) return;
        setIsSelectMode(true);
        setSelectedFolders(new Set([id]));
      },
      confirmDelete(id: string) {
        if (!isSelectMode) setFolderToDelete(id);
      },
    },
  };
}

export type FolderControls = ReturnType<typeof useEntryList>['folderControls'];
