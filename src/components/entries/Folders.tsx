import { Folder as FolderIcon } from 'lucide-react';
import { useLongPress } from '../../hooks/useLongPress';
import type { Folder } from '../../types';
import type { FolderControls } from './useEntryList';

const colors = {
  note: { active: 'bg-indigo-100 text-indigo-700', selected: 'bg-indigo-500 text-white', action: 'bg-indigo-600' },
  diary: { active: 'bg-orange-100 text-orange-700', selected: 'bg-orange-500 text-white', action: 'bg-orange-500' },
};
const pill = 'whitespace-nowrap px-4 py-1.5 rounded-full text-sm font-medium transition-colors ';
const neutral = 'bg-gray-100 text-gray-600 hover:bg-gray-200';

function FolderItem({ folder, controls }: { folder: Folder; controls: FolderControls }) {
  const { selectFolder, openFolder, confirmDelete, type, isSelectMode, selectedFolders, activeFolderId } = controls;
  const gesture = useLongPress(() => selectFolder(folder.id), () => openFolder(folder.id));
  const selected = isSelectMode ? selectedFolders.has(folder.id) : activeFolderId === folder.id;
  return (
    <button {...gesture} onDoubleClick={() => confirmDelete(folder.id)}
      onClick={event => { if (event.detail === 0) openFolder(folder.id); }}
      aria-pressed={selected} className={pill + 'flex items-center gap-1 select-none ' +
        (selected ? colors[type][isSelectMode ? 'selected' : 'active'] : neutral)}>
      <FolderIcon size={14} />{folder.name}
    </button>
  );
}

export function FolderBar({ controls }: { controls: FolderControls }) {
  const { activeFolderId, type, isSelectMode, folders, openFolder } = controls;
  return (
    <div className="bg-white border-b border-gray-100 px-4 py-2 flex gap-2 overflow-x-auto no-scrollbar">
      <button onClick={() => openFolder(null)}
        className={pill + (!activeFolderId && !isSelectMode ? colors[type].active : neutral)}>全部</button>
      {folders.map(folder => <FolderItem key={folder.id} folder={folder} controls={controls} />)}
    </div>
  );
}

export function FolderDialog({ controls }: { controls: FolderControls }) {
  const { type, showFolderModal, folderToDelete, cancelCreate, cancelDelete, createFolder, deleteFolder } = controls;
  if (!showFolderModal && !folderToDelete) return null;
  return (
    <div className="absolute inset-0 bg-black/50 z-[100] flex items-center justify-center p-4">
      <form className="bg-white rounded-2xl w-full max-w-sm shadow-2xl p-6" onSubmit={event => {
        event.preventDefault();
        if (showFolderModal) createFolder(String(new FormData(event.currentTarget).get('name') || ''));
        else deleteFolder();
      }}>
        <h2 className="text-lg font-bold text-gray-800 mb-4">{showFolderModal ? '新建文件夹' : '删除文件夹'}</h2>
        {showFolderModal
          ? <input name="name" required autoFocus placeholder="文件夹名称" className="w-full p-3 border rounded-xl mb-4" />
          : <p className="text-gray-500 mb-6">确定要删除这个文件夹吗？里面的{type === 'note' ? '记事' : '日记'}将移至“全部”。</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={showFolderModal ? cancelCreate : cancelDelete} className="px-4 py-2 text-gray-500">取消</button>
          <button type="submit" className={'px-4 py-2 text-white rounded-lg ' + (showFolderModal ? colors[type].action : 'bg-red-500')}>
            {showFolderModal ? '创建' : '删除'}
          </button>
        </div>
      </form>
    </div>
  );
}
