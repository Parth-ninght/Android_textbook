import { Folder as FolderIcon, FolderPlus, Layers } from 'lucide-react';
import { useLongPress } from '../../hooks/useLongPress';
import type { Folder } from '../../types';
import type { FolderControls } from './useEntryList';

function FolderItem({ folder, controls }: { folder: Folder; controls: FolderControls }) {
  const { selectFolder, openFolder, confirmDelete, isSelectMode, selectedFolders, activeFolderId } = controls;
  const gesture = useLongPress(() => selectFolder(folder.id), () => openFolder(folder.id));
  const selected = isSelectMode ? selectedFolders.has(folder.id) : activeFolderId === folder.id;
  return (
    <button {...gesture} onDoubleClick={() => confirmDelete(folder.id)}
      onClick={event => { if (event.detail === 0) openFolder(folder.id); }}
      aria-pressed={selected} className="folder-pill" title={folder.name}>
      <FolderIcon size={16} /><span className="truncate">{folder.name}</span>
    </button>
  );
}

export function FolderBar({ controls, onCreate }: { controls: FolderControls; onCreate: () => void }) {
  const { activeFolderId, isSelectMode, folders, openFolder } = controls;
  return (
    <div className="folder-bar">
      <div className="folder-scroll">
        <button onClick={() => openFolder(null)} className="folder-pill" aria-pressed={!activeFolderId && !isSelectMode}>
          <Layers size={16} />全部
        </button>
        {folders.map(folder => <FolderItem key={folder.id} folder={folder} controls={controls} />)}
      </div>
      {!isSelectMode && (
        <button className="folder-add" aria-label="新建文件夹" onClick={onCreate}>
          <FolderPlus size={17} /><span>新建文件夹</span>
        </button>
      )}
    </div>
  );
}

export function FolderDialog({ controls }: { controls: FolderControls }) {
  const { type, showFolderModal, folderToDelete, cancelCreate, cancelDelete, createFolder, deleteFolder } = controls;
  if (!showFolderModal && !folderToDelete) return null;
  return (
    <div data-section={type === 'diary' ? 'diary' : 'notes'} className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4">
      <form role="dialog" aria-labelledby="folder-title" className="bg-surface rounded-2xl w-full max-w-sm shadow-2xl p-6" onSubmit={event => {
        event.preventDefault();
        if (showFolderModal) createFolder(String(new FormData(event.currentTarget).get('name') || ''));
        else deleteFolder();
      }}>
        <h2 id="folder-title" className="text-lg font-bold text-gray-800 mb-4">{showFolderModal ? '新建文件夹' : '删除文件夹'}</h2>
        {showFolderModal
          ? <input name="name" required autoFocus aria-label="文件夹名称" placeholder="文件夹名称" className="w-full p-3 border rounded-xl mb-4" />
          : <p className="text-gray-500 mb-6">确定要删除这个文件夹吗？里面的{type === 'note' ? '记事' : '日记'}将移至“全部”。</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={showFolderModal ? cancelCreate : cancelDelete} className="px-4 py-2 text-gray-500">取消</button>
          <button type="submit" className={'px-4 py-2 text-white rounded-lg ' + (showFolderModal ? 'bg-action' : 'bg-red-500')}>
            {showFolderModal ? '创建' : '删除'}
          </button>
        </div>
      </form>
    </div>
  );
}
