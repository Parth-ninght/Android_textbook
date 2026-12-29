import { readRecords, revision, writeRecords, type WriteOptions } from '../idb';
import { publishCommit, resolveStored, waitForLocalWrites } from '../storage';
import { validate, type Kind, type Snapshot } from './model';

const folderKey = { notes: 'app_note_folders', diaries: 'app_diary_folders' };

export interface SyncState {
  local: Snapshot;
  base?: Snapshot;
  etag?: string;
  expected?: WriteOptions['expected'];
}

export interface SyncRepository {
  load(kind: Kind, key: string): Promise<SyncState>;
  save(data: Snapshot, key: string, base: Snapshot, etag?: string, expected?: SyncState['expected']): Promise<void>;
}

export const storage: SyncRepository = {
  async load(kind, key) {
    const itemKey = 'app_' + kind;
    const keys = kind === 'books' ? [itemKey] : [itemKey, folderKey[kind]];
    await waitForLocalWrites(keys);
    const records = await readRecords([...keys, key]);
    const saved = records.get(key);
    const base = saved?.value as Snapshot | undefined;
    if (saved) {
      if (!base || base.kind !== kind) throw new Error('本机同步记录异常，已停止同步');
      validate(base);
    }

    const items = resolveStored(itemKey, records.get(itemKey));
    const folders = kind === 'books' ? undefined : resolveStored(folderKey[kind], records.get(folderKey[kind]));
    if (base && (items === undefined || (kind !== 'books' && folders === undefined))) {
      throw new Error('本机缺少上次同步的数据，已停止以防误删');
    }
    const local = kind === 'books'
      ? { kind, books: items ?? [] }
      : { kind, [kind]: items ?? [], folders: folders ?? [] };
    const expected = new Map([...keys, key].map(k => [k, revision(records.get(k))]));
    return { local: validate(local as Snapshot), base, etag: saved?.etag, expected };
  },

  async save(data, key, base, etag, expected) {
    const values = data.kind === 'books'
      ? { app_books: data.books }
      : { ['app_' + data.kind]: data.kind === 'notes' ? data.notes : data.diaries, [folderKey[data.kind]]: data.folders };
    await waitForLocalWrites(Object.keys(values));
    const ts = Date.now();
    await writeRecords({ ...values, [key]: base }, ts, { baseKey: key, etag, expected });
    publishCommit(values, ts);
  },
};
