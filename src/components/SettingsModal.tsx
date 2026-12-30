import { useEffect, useRef } from 'react';
import { Palette, SlidersHorizontal, X } from 'lucide-react';
import type { AppSettings } from '../types';
import CloudSync from './CloudSync';

interface Props {
  settings: AppSettings;
  updateSettings: (updates: Partial<AppSettings>) => void;
  syncBusy: boolean;
  setSyncBusy: (busy: boolean) => void;
  onClose: () => void;
}

const preferences = [
  ['bringToFrontOnEdit', '修改后置顶', '编辑作品、章节、记事或日记后，自动移至列表顶部。'],
  ['bringToFrontOnRead', '阅读后置顶', '阅读作品或查看记事、日记后，自动移至列表顶部。'],
  ['showWritingStats', '显示写作统计', '退出作品时显示本次写作的字数、用时和效率。'],
] as const;

export default function SettingsModal({ settings, updateSettings, syncBusy, setSyncBusy, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog ref={dialog} className="settings-dialog" aria-labelledby="settings-title" onCancel={e => {
      e.preventDefault();
      if (!syncBusy) onClose();
    }}>
      <header>
        <h2 id="settings-title" className="text-xl font-bold">设置</h2>
        <button disabled={syncBusy} aria-label="关闭设置" onClick={onClose}><X size={21} /></button>
      </header>
      <div className="settings-body">
        <section className="settings-card">
          <h3 className="settings-heading"><SlidersHorizontal size={18} />使用偏好</h3>
          {preferences.map(([key, name, help]) => (
            <label className="preference" key={key}>
              <span>{name}<small>{help}</small></span>
              <input type="checkbox" role="switch" aria-label={name}
                checked={key === 'bringToFrontOnRead' ? settings[key] !== false : settings[key]}
                onChange={event => updateSettings({ [key]: event.target.checked })} />
            </label>
          ))}
        </section>
        <section className="settings-card">
          <h3 className="settings-heading"><Palette size={19} />沉浸模式主题</h3>
          <div className="theme-colors">
            <label>背景颜色
              <input type="color" value={settings.immersiveBgColor}
                onChange={e => updateSettings({ immersiveBgColor: e.target.value })} />
            </label>
            <label>文字颜色
              <input type="color" value={settings.immersiveTextColor}
                onChange={e => updateSettings({ immersiveTextColor: e.target.value })} />
            </label>
          </div>
        </section>
        <CloudSync busy={syncBusy} setBusy={setSyncBusy} settings={settings} updateSettings={updateSettings} />
      </div>
    </dialog>
  );
}
