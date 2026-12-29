import { readRecords, writeRecords, type IdbRecord } from './idb';

const IDB_ONLY_SUFFIX = '__idb_only';
const TS_SUFFIX = '__ts';
const SYNC_EVENT = 'app-storage-sync';

const pending = new Map<string, Promise<void>>();
const failed = new Set<string>();

function plusStorage(): Storage | undefined {
  return (window as Window & { plus?: { storage?: Storage } }).plus?.storage;
}

export function resolveStored<T>(key: string, record?: IdbRecord<T> | null): T | undefined {
  const storage = window.localStorage;
  const ts = Number(storage.getItem(key + TS_SUFFIX) || 0);
  const only = storage.getItem(key + IDB_ONLY_SUFFIX) === '1';
  if (only && (!record || record.ts < ts)) throw new Error('本机数据尚未保存，请稍后重试');
  if (record && (only || record.ts >= ts)) return record.value;
  const raw = storage.getItem(key) ?? plusStorage()?.getItem(key);
  if (raw != null) return JSON.parse(raw);
  if (ts > 0 && (!record || record.ts < ts)) throw new Error('缺少最新的本机数据');
  return record?.value;
}

// Hooks mounted together share one read-only transaction. The batch is
// discarded when the read starts, so later visits never reuse old values.
export function batchReader(read: typeof readRecords) {
  let batch: { keys: Set<string>; result: ReturnType<typeof readRecords> } | undefined;

  return async function get<T>(key: string) {
    if (!batch) {
      const keys = new Set<string>();
      const result = Promise.resolve().then(() => {
        batch = undefined;
        return read([...keys]);
      });
      batch = { keys, result };
    }
    batch.keys.add(key);
    const records = await batch.result;
    return (records.get(key) as IdbRecord<T>) ?? null;
  };
}

const readForView = batchReader(readRecords);

export async function loadStored<T>(key: string) {
  let record: IdbRecord<T> | null = null;
  try {
    record = await readForView<T>(key);
  } catch (error) {
    // Allow small, mirrored records to remain usable without IndexedDB.
    if (window.localStorage.getItem(key) == null && !plusStorage()?.getItem(key)) throw error;
  }
  return resolveStored(key, record);
}

function mirror(key: string, value: unknown, ts: number): boolean {
  try {
    const storage = window.localStorage;
    // Once the quota is reached, avoid serializing megabytes on every edit.
    if (storage.getItem(key + IDB_ONLY_SUFFIX) === '1') return false;
    const raw = JSON.stringify(value);
    storage.setItem(key, raw);
    storage.setItem(key + TS_SUFFIX, String(ts));
    try {
      plusStorage()?.setItem(key, raw);
    } catch (error) {
      console.warn('plus.storage write failed', error);
    }
    return true;
  } catch {
    return false;
  }
}

// Never remove the previous mirror until the replacement has committed.
function markIdbOnly(key: string, ts: number) {
  try {
    const storage = window.localStorage;
    if (Number(storage.getItem(key + TS_SUFFIX)) > ts) return;
    storage.removeItem(key);
    storage.setItem(key + IDB_ONLY_SUFFIX, '1');
    storage.setItem(key + TS_SUFFIX, String(ts));
    plusStorage()?.removeItem(key);
  } catch (error) {
    console.warn('无法更新本机存储标记', error);
  }
}

function publish(key: string, value: unknown) {
  window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { key, value } }));
}

export function subscribeStored<T>(key: string, receive: (value: T) => void) {
  const handler = (event: Event) => {
    const { detail } = event as CustomEvent<{ key: string; value: T }>;
    if (detail.key === key) receive(detail.value);
  };
  window.addEventListener(SYNC_EVENT, handler);
  return () => window.removeEventListener(SYNC_EVENT, handler);
}

export function saveLocal(key: string, value: unknown) {
  const ts = Date.now();
  const mirrored = mirror(key, value, ts);
  const task = writeRecords({ [key]: value }, ts).then(() => {
    if (pending.get(key) !== task) return;
    if (!mirrored) markIdbOnly(key, ts);
    failed.delete(key);
  }, error => {
    if (pending.get(key) !== task) return;
    console.warn('IndexedDB write failed', error);
    if (mirrored) failed.delete(key);
    else {
      if (failed.has(key)) return;
      failed.add(key);
      window.alert('本机保存失败，最新修改仅保留在当前页面。请勿退出，先导出备份或释放空间后重新保存。');
    }
  }).finally(() => {
    if (pending.get(key) === task) pending.delete(key);
  });
  pending.set(key, task);
  publish(key, value);
}

export async function waitForLocalWrites(keys: string[]) {
  await Promise.all(keys.map(key => pending.get(key)));
  if (keys.some(key => failed.has(key) || pending.has(key))) {
    throw new Error('本机修改尚未保存，请检查剩余空间并重试');
  }
}

export function publishCommit(values: Record<string, unknown>, ts: number) {
  for (const [key, value] of Object.entries(values)) {
    if (pending.has(key)) continue;
    if (!mirror(key, value, ts)) markIdbOnly(key, ts);
    publish(key, value);
  }
}
