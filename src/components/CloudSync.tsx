import { useState } from 'react';
import { Cloud, Download, Eye, EyeOff, RefreshCw, Settings as SettingsIcon } from 'lucide-react';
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
      setStatus('正在准备同步…');
      const { ArchiveError, syncOne } = await import('../lib/sync');
      for (const kind of kinds.filter(k => selected.includes(k))) {
        current = modules[kind].label;
        setStatus([...results, '正在处理' + current + '…'].join('\n'));
        try {
          const result = await syncOne(dav, kind, mode === 'download', message => window.confirm(message));
          results.push(current + ' · ' + result);
        } catch (error) {
          // A malformed archive is isolated to one module. Stop on network,
          // authentication or storage failures shared by the whole operation.
          if (!(error instanceof ArchiveError)) throw error;
          setFailed(true);
          results.push(current + ' · ' + error.message);
        }
      }
      setStatus(results.join('\n'));
    } catch (err) {
      setFailed(true);
      if (!current) setExpanded(true);
      const message = err instanceof Error ? err.message : '请检查网络和坚果云设置';
      setStatus([...results, current ? current + '同步中止，' + message : message].join('\n'));
    } finally {
      setBusy(false);
    }
  };

  const input = 'block w-full mt-1 px-3 py-2 rounded-lg border border-stone-200 text-sm bg-white';
  return (
    <fieldset disabled={busy} className="min-w-0 space-y-4 text-stone-800 border-b pb-5">
      <div className="flex items-center gap-2">
        <Cloud className="text-amber-600" size={22} />
        <h3 className="font-semibold flex-1">坚果云同步</h3>
        <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
          className="flex items-center gap-1 text-sm text-stone-600 p-1">
          <SettingsIcon size={16} />配置
        </button>
      </div>
      {expanded && (
        <div className="bg-stone-50 p-3 rounded-xl space-y-3 text-xs text-stone-600">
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
          <button onClick={() => run('test')} className="w-full py-2 text-sm border rounded-lg bg-white">测试连接</button>
        </div>
      )}
      <div className="space-y-1">
        {kinds.map(kind => (
          <label key={kind} className="flex gap-2 items-center py-2 cursor-pointer">
            <input type="checkbox" checked={selected.includes(kind)} className="w-4 h-4 accent-amber-600"
              onChange={e => setSelected(e.target.checked ? [...selected, kind] : selected.filter(k => k !== kind))} />
            <span className="text-sm font-medium">{modules[kind].label}</span>
            <span className="text-xs text-stone-500">{descriptions[kind]}</span>
          </label>
        ))}
      </div>
      <p className="text-xs leading-5 text-stone-500">
        双向同步会合并本机和云端内容，冲突时保留两份。首次同步会读取旧 JSON，另存为 WriterSync 下的 ZIP。请在所有手机上使用新版。
      </p>
      <div className="flex flex-wrap gap-2 text-sm">
        <button onClick={() => run('sync')} disabled={busy || !selected.length}
          className="flex-1 flex gap-1 items-center justify-center py-3 bg-stone-900 text-white rounded-xl disabled:opacity-50">
          <RefreshCw size={16} />双向同步
        </button>
        <button onClick={() => run('download')} disabled={busy || !selected.length}
          className="flex-1 flex gap-1 items-center justify-center py-3 bg-amber-50 text-amber-800 rounded-xl disabled:opacity-50">
          <Download size={16} />仅下载合并
        </button>
      </div>
      {status && <p role="status" className={'text-sm whitespace-pre-line break-words ' +
        (failed ? 'text-red-700' : busy ? 'text-blue-700' : 'text-emerald-700')}>{status}</p>}
    </fieldset>
  );
}
