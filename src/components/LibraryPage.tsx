import type { ReactNode } from 'react';
import { Plus, Settings } from 'lucide-react';
import { Stationery } from './Stationery';

const sections = {
  notes: { title: '记事本', empty: '暂无记事', hint: '记下一个想法，或列一份待办清单。', create: '新建记事' },
  diary: { title: '岁月拾遗', empty: '写下第一篇日记吧', hint: '从今天的心情和天气写起。', create: '新建日记' },
  writer: { title: '作品', empty: '暂无作品', hint: '新建一部作品，或从「更多」导入已有书稿。', create: '新建作品' },
};

interface Props {
  section: keyof typeof sections;
  count: number;
  selection?: ReactNode;
  actions: ReactNode;
  filters?: ReactNode;
  children: ReactNode;
  onCreate: () => void;
  onSettings: () => void;
  inFolder?: boolean;
}

export function LibraryPage({ section, count, selection, actions, filters, children, onCreate, onSettings, inFolder }: Props) {
  const copy = sections[section];
  const create = !selection && (
    <button className="create-action" title={copy.create} aria-label={copy.create} onClick={onCreate}>
      <Plus size={20} /><span>{copy.create}</span>
    </button>
  );

  return (
    <div className="library-page" data-section={section}>
      <header className="library-header">
        {selection || (
          <>
            <h1>{copy.title}</h1>
            {count > 0 && <span className="entry-count">{count} {section === 'writer' ? '部' : '篇'}</span>}
            <div className="library-actions">
              {actions}
              <button className="mobile-settings" aria-label="设置" title="设置" onClick={onSettings}>
                <Settings size={20} />
              </button>
              {count > 0 && create}
            </div>
          </>
        )}
      </header>
      {filters}
      <div className="library-scroll overflow-y-auto">
        {count > 0 ? children : (
          <div className="empty-library">
            <Stationery section={section} />
            <h2>{inFolder ? '文件夹还是空的' : copy.empty}</h2>
            <p>{inFolder ? '在这里新建的内容会放入当前文件夹。' : copy.hint}</p>
            {create}
          </div>
        )}
      </div>
    </div>
  );
}
