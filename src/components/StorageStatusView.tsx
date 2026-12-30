import { useLayoutEffect } from 'react';
import type { StorageStatus } from '../store';

// The previous panel stays visible but inert until this panel has content
// (or an error). Inactive pages never complete another tab's navigation.
export function useTabReady(status: StorageStatus, onReady?: () => void) {
  useLayoutEffect(() => {
    if (status !== 'loading') onReady?.();
  }, [status, onReady]);
}

export function StorageStatusView({ status, switching }: { status?: StorageStatus; switching?: boolean }) {
  if (status === 'error') {
    return (
      <div className="p-6 text-center text-sm text-gray-600" role="alert">
        无法读取本机数据。为保护已有内容，已暂停编辑。请检查存储权限和可用空间后重新打开。
      </div>
    );
  }

  if (switching) {
    return <div className="loading-placeholder absolute inset-x-0 top-0 z-20 h-0.5 bg-brand-400"
      role="status" aria-label="正在切换页面" aria-busy="true" />;
  }

  return (
    <div className="loading-placeholder p-4 space-y-5" role="status" aria-label="正在读取本机内容" aria-busy="true">
      <div className="h-5 w-20 rounded bg-gray-200" />
      {[0, 1, 2].map(row => (
        <div key={row} className="space-y-3 rounded-xl border border-gray-100 bg-surface p-4">
          <div className="h-4 w-1/3 rounded bg-gray-200" />
          <div className="h-3 w-5/6 rounded bg-gray-100" />
          <div className="h-3 w-1/2 rounded bg-gray-100" />
        </div>
      ))}
    </div>
  );
}
