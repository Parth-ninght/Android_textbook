export interface IdbRecord<T = unknown> {
  value: T;
  ts: number;
  etag?: string;
  revision?: string;
}

const DB_NAME = 'suishouji_idb';
const DB_VERSION = 1;
const STORE_NAME = 'kv';

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is not supported'));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); dbPromise = null; };
        db.onclose = () => { dbPromise = null; };
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = null;
        reject(request.error || new Error('Failed to open IndexedDB'));
      };
    });
  }
  return dbPromise;
}

// Read a module and its merge base from one consistent transaction.
export async function readRecords(keys: string[]): Promise<Map<string, IdbRecord>> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME);
    const records = new Map<string, IdbRecord>();
    tx.oncomplete = () => resolve(records);
    tx.onabort = () => reject(tx.error || new Error('无法读取本机数据'));
    const store = tx.objectStore(STORE_NAME);
    for (const key of keys) {
      const request = store.get(key);
      request.onsuccess = () => {
        if (request.result) records.set(key, request.result);
      };
    }
  });
}

export async function readRecord<T>(key: string): Promise<IdbRecord<T> | null> {
  const records = await readRecords([key]);
  return (records.get(key) as IdbRecord<T>) ?? null;
}

export class LocalChangeError extends Error {
  constructor() { super('本机内容有变化，已保留本机修改，请重新同步'); }
}

export function revision(record?: IdbRecord) {
  return record?.revision ?? record?.ts;
}

export interface WriteOptions {
  expected?: Map<string, string | number | undefined>;
  baseKey?: string;
  etag?: string;
}

export async function writeRecords(values: Record<string, unknown>, ts: number, options: WriteOptions = {}) {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error('无法保存数据，请检查手机剩余空间'));
    const write = () => {
      try {
        const token = ts + '-' + Math.random().toString(36).slice(2);
        for (const [key, value] of Object.entries(values)) {
          const record: IdbRecord = { value, ts, revision: token };
          if (key === options.baseKey && options.etag) record.etag = options.etag;
          store.put(record, key);
        }
      } catch (error) {
        tx.abort();
        reject(error);
      }
    };

    // Check inside the write transaction. A separate read before saving would
    // still allow another tab to commit an edit between the two transactions.
    let pending = options.expected?.size ?? 0;
    if (!pending) return write();
    for (const [key, expected] of options.expected) {
      const request = store.get(key);
      request.onsuccess = () => {
        if (revision(request.result) !== expected) {
          tx.abort();
          reject(new LocalChangeError());
          return;
        }
        if (--pending === 0) write();
      };
    }
  });
}
