import { memo, useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { StorageStatusView, useTabReady } from './StorageStatusView';

// Start fetching a view before its first render. A resolved module is usable
// immediately, including when the user opens a tab that was warmed on idle.
export function loadView<P extends object>(load: () => Promise<ComponentType<P>>, fallback?: ReactNode) {
  let component: ComponentType<P> | undefined;
  let pending: Promise<ComponentType<P>> | undefined;

  function preload() {
    return pending ??= load().then(view => {
      component = view;
      return view;
    }, error => {
      pending = undefined;
      throw error;
    });
  }

  function View(props: P & { onReady?: () => void }) {
    const [Page, setPage] = useState(() => component);
    const [failed, setFailed] = useState(false);
    const [retrying, setRetrying] = useState(false);
    useTabReady(failed ? 'error' : 'loading', props.onReady);
    useEffect(() => {
      if (Page || failed) return;
      let active = true;
      preload().then(view => {
        if (active) setPage(() => view);
      }, () => {
        if (active) setFailed(true);
      });
      return () => { active = false; };
    }, [Page, failed]);

    if (Page) return <Page {...props} />;
    if (failed) {
      return (
        <div className="h-full bg-surface p-6 text-sm text-center text-gray-600" role="alert">
          页面未能打开。<button className="text-brand-600" onClick={() => {
            setRetrying(true);
            setFailed(false);
          }}>重试</button>
        </div>
      );
    }
    return fallback ?? (retrying ? <StorageStatusView /> : null);
  }

  return Object.assign(memo(View), { preload });
}
