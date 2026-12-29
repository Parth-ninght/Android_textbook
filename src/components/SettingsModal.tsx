import { X } from 'lucide-react';
import type { AppSettings } from '../types';
import CloudSync from './CloudSync';

interface Props {
  settings: AppSettings;
  updateSettings: (updates: Partial<AppSettings>) => void;
  syncBusy: boolean;
  setSyncBusy: (busy: boolean) => void;
  onClose: () => void;
}

export default function SettingsModal({ settings, updateSettings, syncBusy, setSyncBusy, onClose }: Props) {
  return (
    <div className="absolute inset-0 bg-black/50 z-[100] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex justify-between items-center p-4 border-b flex-shrink-0">
          <h2 className="text-lg font-bold text-gray-800">设置</h2>
          <button disabled={syncBusy} aria-label="关闭设置" onClick={onClose} className="text-gray-500 hover:text-gray-800">
            <X size={24} />
          </button>
        </div>
        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          <CloudSync busy={syncBusy} setBusy={setSyncBusy} settings={settings} updateSettings={updateSettings} />

          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-medium text-gray-800">修改后置顶</h3>
              <p className="text-xs text-gray-500 mt-1">编辑作品、章节、记事或日记后，自动将其移动到列表最上方。</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={settings.bringToFrontOnEdit}
                onChange={(e) => updateSettings({ bringToFrontOnEdit: e.target.checked })}
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
            </label>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-medium text-gray-800">阅读后置顶</h3>
              <p className="text-xs text-gray-500 mt-1">阅读作品或查看记事、日记后，自动将其移动到列表最上方。</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={settings.bringToFrontOnRead !== false}
                onChange={(e) => updateSettings({ bringToFrontOnRead: e.target.checked })}
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
            </label>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-medium text-gray-800">显示写作统计</h3>
              <p className="text-xs text-gray-500 mt-1">退出作品时显示本次码字字数、用时和效率。</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={settings.showWritingStats}
                onChange={(e) => updateSettings({ showWritingStats: e.target.checked })}
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
            </label>
          </div>

          <div>
            <h3 className="font-medium text-gray-800 mb-3">沉浸模式主题</h3>
            <div className="flex gap-4">
              <div className="flex-1">
                <label className="text-xs text-gray-500 block mb-1">背景颜色</label>
                <div className="relative rounded-lg overflow-hidden h-10 border border-gray-200">
                  <input
                    type="color"
                    value={settings.immersiveBgColor}
                    onChange={(e) => updateSettings({ immersiveBgColor: e.target.value })}
                    className="absolute -top-2 -left-2 w-16 h-16 cursor-pointer"
                  />
                </div>
              </div>
              <div className="flex-1">
                <label className="text-xs text-gray-500 block mb-1">文字颜色</label>
                <div className="relative rounded-lg overflow-hidden h-10 border border-gray-200">
                  <input
                    type="color"
                    value={settings.immersiveTextColor}
                    onChange={(e) => updateSettings({ immersiveTextColor: e.target.value })}
                    className="absolute -top-2 -left-2 w-16 h-16 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
