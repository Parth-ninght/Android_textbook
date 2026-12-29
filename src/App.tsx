/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Edit3, Calendar, BookOpen, LogOut } from 'lucide-react';
import { useLocalStorage } from './store';
import type { AppSettings } from './types';
import { useExitPrompt } from './hooks/useExitPrompt';
import { useHardwareBack } from './hooks/useHardwareBack';
import { StorageStatusView } from './components/StorageStatusView';
import SettingsModal from './components/SettingsModal';
import { loadView } from './components/loadView';
import { openDb } from './lib/idb';

const tabs = [
  { id: 'notes', label: '记事', color: 'text-indigo-600', icon: Edit3, Page: loadView(() => import('./components/Notes').then(m => m.default)) },
  { id: 'diary', label: '日记', color: 'text-orange-500', icon: Calendar, Page: loadView(() => import('./components/Diary').then(m => m.default)) },
  { id: 'writer', label: '作家', color: 'text-indigo-900', icon: BookOpen, Page: loadView(() => import('./components/Writer').then(m => m.default)) },
] as const;
type Tab = typeof tabs[number]['id'];

// This small mirror is a loading hint only. IndexedDB still decides which
// page to show and supplies the authoritative data before editing is enabled.
export function prepareFirstTab() {
  // Start opening the database alongside the page download. The hooks still
  // read fresh records and handle storage failures before enabling edits.
  void openDb().catch(() => {});
  let id: unknown;
  try {
    id = JSON.parse(window.localStorage.getItem('app_activeTab') ?? 'null');
  } catch {
    // A missing or unreadable mirror does not block the normal storage read.
  }
  const first = tabs.find(t => t.id === id) ?? tabs[0];
  void first.Page.preload().catch(() => {});
}

function warmOtherTabs() {
  const warm = () => {
    for (const { Page } of tabs) void Page.preload().catch(() => {});
  };
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(warm);
    return () => window.cancelIdleCallback(id);
  }
  const timer = window.setTimeout(warm, 500);
  return () => window.clearTimeout(timer);
}

const defaultSettings: AppSettings = {
  bringToFrontOnEdit: true,
  bringToFrontOnRead: true,
  immersiveBgColor: '#1a1a1a',
  immersiveTextColor: '#e5e7eb',
  showWritingStats: true
};

// Mount each page on first use, keeping its selection and scroll position.
function TabPanel({ active, retained, children }: { active: boolean; retained: boolean; children: ReactNode }) {
  const [visited, setVisited] = useState(active);
  useEffect(() => { if (active) setVisited(true); }, [active]);
  if (!active && !visited) return null;
  return (
    <div hidden={!active && !retained} inert={!active} aria-hidden={!active}
      className={active ? 'absolute inset-0 z-10' : 'absolute inset-0'}>
      {children}
    </div>
  );
}

export default function App() {
  const [tab, setActiveTab, tabStatus] = useLocalStorage<Tab>('app_activeTab', 'notes');
  const [visibleTab, setVisibleTab] = useState<Tab>();
  const [isEditing, setIsEditing] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [storedSettings, setStoredSettings, settingsStatus] = useLocalStorage<AppSettings>('app_settings', defaultSettings);
  const { showExitPrompt, confirmExit, cancelExit } = useExitPrompt();

  useHardwareBack(showSettings, () => {
    if (syncBusy) return false;
    setShowSettings(false);
  });
  useHardwareBack(showExitPrompt, cancelExit);

  const ready = tabStatus !== 'loading' && settingsStatus === 'ready';
  const activeTab = tabs.some(t => t.id === tab) ? tab : 'notes';
  const firstPageReady = visibleTab !== undefined;
  useEffect(() => {
    if (firstPageReady) return warmOtherTabs();
  }, [firstPageReady]);
  const settings = useMemo(() => ({ ...defaultSettings, ...storedSettings }), [storedSettings]);
  const openSettings = useCallback(() => setShowSettings(true), []);
  const showPage = useCallback(() => setVisibleTab(activeTab), [activeTab]);
  const updateSettings = (updates: Partial<AppSettings>) => {
    setStoredSettings(previous => ({ ...previous, ...updates }));
  };

  return (
    <div className="bg-gray-100 min-h-screen flex justify-center">
      <div className="w-full max-w-md bg-white h-screen flex flex-col shadow-2xl relative overflow-hidden">
        <div className="flex-1 overflow-hidden relative">
          {/* One indicator spans settings, module and data reads without restarting the fade. */}
          {(!ready || activeTab !== visibleTab) &&
            <StorageStatusView status={settingsStatus} switching={firstPageReady} />}
          {ready && tabs.map(({ id, Page }) => (
            <TabPanel key={id} active={activeTab === id} retained={visibleTab === id}>
              <Page setIsEditing={setIsEditing} settings={settings} onOpenSettings={openSettings}
                isActiveTab={activeTab === id} onReady={activeTab === id ? showPage : undefined} />
            </TabPanel>
          ))}
        </div>
        {ready && !isEditing && (
          <nav className="bg-white border-t border-gray-100 flex justify-around items-center p-2 pb-safe z-50 relative">
            {tabs.map(({ id, label, icon: Icon, color, Page }) => (
              <button key={id} onPointerDown={() => void Page.preload().catch(() => {})}
                onClick={() => setActiveTab(id)} aria-current={activeTab === id ? 'page' : undefined}
                className={'flex flex-col items-center p-2 rounded-xl transition-colors min-w-[64px] ' +
                  (activeTab === id ? color : 'text-gray-400 hover:text-gray-600')}>
                <Icon size={24} className="mb-1" />
                <span className="text-[10px] font-medium">{label}</span>
              </button>
            ))}
          </nav>
        )}
        {showSettings && (
          <SettingsModal settings={settings} updateSettings={updateSettings} syncBusy={syncBusy}
            setSyncBusy={setSyncBusy} onClose={() => setShowSettings(false)} />
        )}

        {/* Exit Prompt Modal */}
        {showExitPrompt && (
          <div className="absolute inset-0 bg-black/50 z-[200] flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl w-full max-w-xs overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-200">
              <div className="p-6 text-center">
                <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-4 text-red-500">
                  <LogOut size={32} />
                </div>
                <h2 className="text-xl font-bold text-gray-800 mb-2">退出应用</h2>
                <p className="text-gray-500 text-sm mb-6">您确定要退出应用吗？</p>
                <div className="flex gap-3">
                  <button
                    onClick={cancelExit}
                    className="flex-1 py-3 rounded-xl bg-gray-100 text-gray-700 font-medium hover:bg-gray-200 transition-colors"
                  >
                    取消
                  </button>
                  <button
                    onClick={confirmExit}
                    className="flex-1 py-3 rounded-xl bg-red-500 text-white font-medium hover:bg-red-600 transition-colors"
                  >
                    退出
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
