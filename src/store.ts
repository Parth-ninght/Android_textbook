import { useCallback, useEffect, useRef, useState, type SetStateAction } from 'react';
import { loadStored, saveLocal, subscribeStored } from './lib/storage';

export type StorageStatus = 'loading' | 'ready' | 'error';

export function useLocalStorage<T>(key: string, initialValue: T) {
  const [storedValue, setStoredValue] = useState(initialValue);
  const [status, setStatus] = useState<StorageStatus>('loading');
  const current = useRef(initialValue);
  const initial = useRef(initialValue);

  useEffect(() => {
    let cancelled = false;
    let changed = false;
    const unsubscribe = subscribeStored<T>(key, value => {
      changed = true;
      current.current = value;
      setStoredValue(value);
      setStatus('ready');
    });

    loadStored<T>(key).then(value => {
      if (cancelled || changed) return;
      current.current = value === undefined ? initial.current : value;
      setStoredValue(current.current);
      setStatus('ready');
    }, error => {
      if (cancelled || changed) return;
      console.error('无法读取本机数据', error);
      setStatus('error');
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [key]);

  // Functional updates can run twice in StrictMode. Persist outside React's
  // updater and advance the ref immediately for consecutive edits.
  const setValue = useCallback((update: SetStateAction<T>) => {
    const next = update instanceof Function ? update(current.current) : update;
    if (Object.is(next, current.current)) return;
    current.current = next;
    setStoredValue(next);
    saveLocal(key, next);
  }, [key]);

  return [storedValue, setValue, status] as const;
}
