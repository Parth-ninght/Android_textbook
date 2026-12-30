import { LocalChangeError } from './idb';
import { legacy, pack, unpack } from './syncHelper';
import { modules, type Kind, type Snapshot } from './sync/model';
import { storage, type SyncRepository } from './sync/repository';
import { merge, same } from './syncMerge';
import { strongTag, type Dav } from './webdavClient';

export class ArchiveError extends Error {}

export async function syncOne(
  dav: Pick<Dav, 'account' | 'read' | 'write'>,
  kind: Kind,
  downloadOnly: boolean,
  confirmDeletes: (message: string) => boolean,
  db: SyncRepository = storage,
) {
  const { name, label } = modules[kind];
  const key = 'sync-v2:' + dav.account + ':' + kind;
  const { local, base, etag, expected } = await db.load(kind, key);
  const zip = await dav.read(name + '.zip', base && strongTag(etag));
  const json = zip ? null : await dav.read(name + '.json');
  if (!zip && !json && downloadOnly) return '云端无备份';

  let remote: Snapshot | undefined;
  try {
    if (zip && 'unchanged' in zip) {
      if (!base || zip.etag !== etag) throw new Error();
      if (same(local, base)) return '本机无变化';
      remote = base;
    } else if (zip && 'content' in zip) {
      remote = await unpack(kind, zip.content);
    } else if (json && 'content' in json) {
      remote = legacy(kind, json.content);
    }
  } catch {
    throw new ArchiveError('云端' + (zip ? ' ZIP' : ' JSON') + ' 损坏或格式不兼容，已停止同步');
  }

  // Downloads still use the ZIP base to distinguish edits from conflicts,
  // but a missing row on either side is never a deletion in this mode.
  const { data, conflicts, deletions } = remote
    ? merge(local, remote, zip ? base : undefined, downloadOnly ? 'download' : 'sync')
    : { data: local, conflicts: 0, deletions: 0 };
  if (deletions && !confirmDeletes(label + '有 ' + deletions + ' 项在一端被删除。继续将同步这些删除，取消会跳过本模块。是否继续？')) {
    return '已跳过';
  }

  const upload = !downloadOnly && (!zip || !same(data, remote));
  let nextTag = strongTag(zip?.etag);
  if (upload) {
    const content = await pack(data);
    const current = await db.load(kind, key);
    if (!same(local, current.local) || !same(base, current.base)) throw new LocalChangeError();
    nextTag = await dav.write(name + '.zip', content, zip);
    if (!expected && !same(local, (await db.load(kind, key)).local)) {
      throw new Error('上传期间本机内容有变化，已保留本机修改，请重新同步');
    }
  }
  // Recheck adapters that cannot do a conditional commit themselves.
  if (!expected && !upload) {
    const current = await db.load(kind, key);
    if (!same(local, current.local) || !same(base, current.base)) throw new LocalChangeError();
  }
  const nextBase = downloadOnly ? remote : data;
  const localChanged = !same(local, data);
  if (upload || localChanged || !same(base, nextBase) || nextTag !== etag) {
    try {
      await db.save(data, key, nextBase, nextTag, expected);
    } catch (error) {
      const reason = error instanceof LocalChangeError ? error.message : '本机保存失败，请检查可用空间并重试';
      throw new Error((upload ? '云端已更新，' : '') + reason);
    }
  }
  if (conflicts) return '已保留 ' + conflicts + ' 份冲突副本';
  if (json && upload) return '已迁移至 ZIP';
  return upload ? '已同步' : localChanged ? '已合并到本机' : '本机无变化';
}
