import { AlignLeft, ChevronLeft, Code, Download, Eye, Folder, Redo, Trash2, Undo, X } from 'lucide-react';
import type { Folder as FolderData } from '../../types';

interface SelectionProps {
  count: number;
  onDelete: () => void;
  onExport: () => void;
  onCancel: () => void;
}

export function SelectionActions({ count, onDelete, onExport, onCancel }: SelectionProps) {
  return (
    <div className="selection-actions">
      <strong>已选择 {count} 项</strong>
      <button disabled={!count} onClick={onDelete} className="text-red-600" title="批量删除">
        <Trash2 size={18} />删除
      </button>
      <button disabled={!count} onClick={onExport} className="text-brand-600"><Download size={18} />导出</button>
      <button onClick={onCancel} aria-label="取消选择"><X size={20} /></button>
    </div>
  );
}

const modes = [
  { id: 'rich', icon: AlignLeft, text: '编辑', title: '修饰模式', noteTitle: '修饰模式 (MD)' },
  { id: 'raw', icon: Code, text: '源码', title: '纯编辑模式', noteTitle: '纯编辑模式 (源码)' },
  { id: 'preview', icon: Eye, text: '预览', title: '预览模式', noteTitle: '预览模式' },
] as const;
type Mode = typeof modes[number]['id'];

interface EditorProps {
  kind: '记事' | '日记';
  mode: Mode;
  setMode: (mode: Mode) => void;
  onExit: () => void;
  onDelete: () => void;
  onAction: (command: string) => void;
}

export function EntryToolbar({ kind, mode, setMode, onExit, onDelete, onAction }: EditorProps) {
  return (
    <header className="editor-toolbar">
      <button aria-label="返回列表" onClick={onExit}><ChevronLeft size={23} /><span>{kind}</span></button>
      <div className="mode-switch" role="group" aria-label="编辑模式">
        {modes.map(({ id, icon: Icon, title, noteTitle, text }) => (
          <button key={id} title={kind === '记事' ? noteTitle : title} aria-label={text}
            aria-pressed={mode === id} onClick={() => setMode(id)}>
            <Icon size={18} /><span>{text}</span>
          </button>
        ))}
      </div>
      <div className="editor-actions">
        {mode !== 'preview' && <>
          <button title="撤销" onClick={() => onAction('undo')}><Undo size={19} /></button>
          <button title="重做" onClick={() => onAction('redo')}><Redo size={19} /></button>
        </>}
        <button aria-label={'删除' + kind} onClick={onDelete} className="text-red-500"><Trash2 size={18} /></button>
      </div>
    </header>
  );
}

export function FolderSelect({ folders, value, onChange }: {
  folders: FolderData[]; value?: string | null; onChange: (value: string | null) => void;
}) {
  return (
    <label className="folder-select">
      <Folder size={16} />
      <select aria-label="所属文件夹" value={value || ''} onChange={e => onChange(e.target.value || null)}>
        <option value="">无文件夹</option>
        {folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
      </select>
    </label>
  );
}
