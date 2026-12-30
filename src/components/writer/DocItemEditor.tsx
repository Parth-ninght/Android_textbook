import React, { useState } from 'react';
import { DocItem } from '../../types';
import { ChevronLeft, Redo, Trash2, Undo } from 'lucide-react';
import { DebouncedInput, DebouncedTextarea } from '../DebouncedInputs';
import { DocItemType } from './types';

interface DocItemEditorProps {
  item: DocItem;
  type: DocItemType;
  onExit: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onUpdate: (updates: Partial<DocItem>) => void;
  onDelete: () => void;
  editorTextareaRef: React.RefObject<HTMLTextAreaElement>;
}

export function DocItemEditor({
  item,
  type,
  onExit,
  onUndo,
  onRedo,
  onUpdate,
  onDelete,
  editorTextareaRef
}: DocItemEditorProps) {
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const getTitlePlaceholder = () => {
    if (type === 'outlines') {
      return item.isVolume ? '大纲分组名称' : '大纲标题';
    }
    if (type === 'settings') {
      return item.isVolume ? '设定分组名称' : '设定标题';
    }
    return item.isVolume ? '角色分组名称' : '角色名称';
  };

  const getContentPlaceholder = () => {
    if (type === 'outlines') {
      return '记录大纲内容...';
    }
    if (type === 'settings') {
      return '记录设定内容...';
    }
    return '记录角色档案、性格、背景等...';
  };

  const handleDeleteClick = () => {
    // Except for groups, other things prompt before deleting
    if (item.isVolume) {
      onDelete();
    } else {
      setShowDeleteConfirm(true);
    }
  };

  return (
    <div className="writer-editor">
      <div className="editor-toolbar">
        <button onClick={onExit} aria-label="返回作品">
          <ChevronLeft size={24} />
        </button>
        <div className="editor-actions">
          <button
            onClick={onUndo}
            className="p-2 text-gray-600 hover:text-brand-600"
            title="撤销"
          >
            <Undo size={20} />
          </button>
          <button
            onClick={onRedo}
            className="p-2 text-gray-600 hover:text-brand-600"
            title="重做"
          >
            <Redo size={20} />
          </button>
          <button
            onClick={handleDeleteClick}
            className="text-red-500 hover:bg-red-50 rounded transition-colors"
            title="删除"
          >
            <Trash2 size={20} />
          </button>
        </div>
      </div>

      <div className="writing-paper">
        <DebouncedInput
          key={`title-${item.id}`}
          type="text"
          placeholder={getTitlePlaceholder()}
          defaultValue={item.title}
          onChange={value => onUpdate({ title: value })}
          className="text-2xl font-bold border-none outline-none mb-6 placeholder-gray-300"
        />
        {!item.isVolume && (
          <DebouncedTextarea
            ref={editorTextareaRef}
            key={`content-${item.id}`}
            placeholder={getContentPlaceholder()}
            defaultValue={item.content}
            onChange={value => onUpdate({ content: value })}
            className="flex-1 w-full resize-none border-none outline-none leading-loose text-lg text-gray-700 placeholder-gray-300"
          />
        )}
      </div>

      {/* Delete Item Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-surface rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl p-6 animate-in fade-in zoom-in-95">
            <h2 className="text-lg font-bold text-gray-800 mb-2">
              删除{type === 'outlines' ? '大纲' : type === 'settings' ? '设定' : '角色'}
            </h2>
            <p className="text-gray-500 mb-6">
              确定要删除“{item.title || '无标题'}”吗？此操作不可恢复。
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="px-4 py-2 text-gray-500 hover:bg-gray-100 rounded-lg"
              >
                取消
              </button>
              <button
                onClick={() => {
                  onDelete();
                  setShowDeleteConfirm(false);
                }}
                className="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600"
              >
                删除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
