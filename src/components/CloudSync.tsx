import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Cloud, Download, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { createDav } from '../lib/webdavClient';
import { modules, type Kind } from '../lib/sync/model';
import type { AppSettings } from '../types';

const kinds = Object.keys(modules) as Kind[];
const descriptions = {
  books: '章节、草稿、资料和封面',
  notes: 'Markdown、附件和分类',
  diaries: 'Markdown、天气、心情和附件',
};

interface Props {
  settings: AppSettings;
  updateSettings: (settings: Partial<AppSettings>) => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
}

export default function CloudSync({ settings, updateSettings, busy, setBusy }: Props) {
  const [expanded, setExpanded] = useState(!settings.webdavUrl || !settings.webdavUser || !settings.webdavPassword);
  const [visible, setVisible] = useState(false);
  const [selected, setSelected] = useState(kinds);
  const [status, setStatus] = useState('');
  const [failed, setFailed] = useState(false);
  const statusRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (status) statusRef.current?.scrollIntoView({ block: 'nearest' });
  }, [status]);

  const run = async (mode: 'test' | 'sync' | 'download') => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    const results: string[] = [];
    let current = '';
    try {
      const dav = createDav(settings);
      if (mode === 'test') {
        setStatus('正在测试连接…');
        await dav.test();
        setStatus('连接成功，可以访问 WebDAV 目录。');
        return;
      }
      const downloading = mode === 'download';
      setStatus(downloading ? '正在读取云端备份…' : '正在准备双向同步…');
      const { ArchiveError, syncOne } = await import('../lib/sync');
      for (const kind of kinds.filter(k => selected.includes(k))) {
        current = modules[kind].label;
        setStatus([...results, (downloading ? '正在下载' : '正在同步') + current + '…'].join('\n'));
        try {
          const result = await syncOne(dav, kind, downloading, message => window.confirm(message));
          results.push(current + ' · ' + result);
        } catch (error) {
          // A malformed archive is isolated to one module. Stop on network,
          // authentication or storage failures shared by the whole operation.
          if (!(error instanceof ArchiveError)) throw error;
          setFailed(true);
          results.push(current + ' · ' + error.message);
        }
      }
      setStatus([downloading ? '仅下载完成，云端未改动。' : '双向同步结束。', ...results].join('\n'));
    } catch (err) {
      setFailed(true);
      if (!current) setExpanded(true);
      const message = err instanceof Error ? err.message : '请检查网络和坚果云设置';
      const action = mode === 'download' ? '下载中止，云端未改动。' : '同步中止。';
      setStatus([...results, current ? current + action + message : message].join('\n'));
    } finally {
      setBusy(false);
    }
  };

  const input = 'block w-full mt-1 px-3 py-2 rounded-lg border border-gray-200 text-sm bg-surface';
  return (
    <fieldset disabled={busy} className="settings-card sync-card" aria-labelledby="sync-title">
      <div className="flex items-center gap-2">
        <Cloud className="text-brand-600" size={20} />
        <h3 id="sync-title" className="font-semibold flex-1">坚果云同步</h3>
        <button aria-expanded={expanded} aria-controls="dav-config" onClick={() => setExpanded(!expanded)}
          className="flex items-center gap-1 text-sm text-brand-600 p-1 min-h-10">
          配置<ChevronDown className={expanded ? 'rotate-180' : ''} size={16} />
        </button>
      </div>
      {expanded && (
        <div id="dav-config" className="bg-gray-50 p-3 rounded-xl space-y-3 text-sm text-gray-600">
          <label className="block">WebDAV 地址
            <input className={input} type="url" value={settings.webdavUrl || ''}
              placeholder="https://dav.jianguoyun.com/dav/"
              onChange={e => updateSettings({ webdavUrl: e.target.value })} />
          </label>
          <label className="block">账号
            <input className={input} type="email" value={settings.webdavUser || ''} placeholder="坚果云登录邮箱"
              onChange={e => updateSettings({ webdavUser: e.target.value })} />
          </label>
          <div className="relative">
            <label className="block">第三方应用密码
              <input className={input + ' pr-9'} type={visible ? 'text' : 'password'}
                value={settings.webdavPassword || ''} onChange={e => updateSettings({ webdavPassword: e.target.value })} />
            </label>
            <button aria-label={visible ? '隐藏密码' : '显示密码'} className="absolute right-0 bottom-0 p-3"
              onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={16} /> : <Eye size={16} />}</button>
          </div>
          <button onClick={() => run('test')} className="w-full py-2 text-sm border rounded-lg bg-surface">测试连接</button>
        </div>
      )}
      <div className="sync-modules">
        {kinds.map(kind => (
          <label key={kind} className="flex gap-2 items-center py-2 min-h-11 cursor-pointer">
            <input type="checkbox" checked={selected.includes(kind)} className="w-4 h-4 accent-action"
              onChange={e => setSelected(e.target.checked ? [...selected, kind] : selected.filter(k => k !== kind))} />
            <span className="text-sm font-medium shrink-0">{modules[kind].label}</span>
            <span className="text-xs text-gray-500">{descriptions[kind]}</span>
          </label>
        ))}
      </div>
      <div className="sync-actions">
        <button onClick={() => run('download')} disabled={busy || !selected.length} aria-labelledby="download-label" aria-describedby="download-help">
          <Download size={19} />
          <span id="download-label">仅下载合并</span>
          <small id="download-help">找回云端仍有的记录，保留本机独有内容。不会写入云端。</small>
        </button>
        <button onClick={() => run('sync')} disabled={busy || !selected.length} aria-labelledby="sync-label" aria-describedby="sync-help">
          <RefreshCw size={19} />
          <span id="sync-label">双向同步</span>
          <small id="sync-help">同时更新本机和云端，同步删除前会询问。冲突时保留两份。</small>
        </button>
      </div>
      {!selected.length && <p className="text-sm text-gray-600">请先选择要同步的模块。</p>}
      {status && <p ref={statusRef} role="status" className={'sync-status text-sm whitespace-pre-line break-words ' +
        (failed ? 'text-red-700' : busy ? 'text-blue-700' : 'text-emerald-700')}>{status}</p>}
      <p className="text-xs leading-5 text-gray-500">
        双向同步会将旧版 JSON 备份另存为 WriterSync 目录下的 ZIP。请在各设备上使用新版。
      </p>
    </fieldset>
  );
}
