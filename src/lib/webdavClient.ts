import { Capacitor, registerPlugin } from '@capacitor/core';
import type { AppSettings } from '../types';

type Request = {
  method: 'GET' | 'PUT' | 'PROPFIND' | 'MKCOL';
  url: string;
  authorization: string;
  content?: string;
  etag?: string;
  ifNoneMatch?: string;
  create?: boolean;
};
type Result = { status: number; content?: string; etag?: string };
export type RemoteFile = { content: string; etag?: string };
export type CachedFile = { unchanged: true; etag: string };

// Only strong validators can also protect a later PUT with If-Match.
export function strongTag(value?: string) {
  return typeof value === 'string' && /^"[^"\r\n]*"$/.test(value) ? value : undefined;
}
const native = registerPlugin<{ request(options: Request): Promise<Result> }>('WriterDav');

async function send(options: Request): Promise<Result> {
  if (Capacitor.isNativePlatform()) return native.request(options);
  const response = await fetch('/api/webdav', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(options),
  });
  if (response.status === 413) throw new Error('压缩包超过网页端传输大小限制');
  if (!response.ok) throw new Error('WebDAV 代理请求失败，请检查网络或服务器');
  return response.json();
}

function fail(status: number): never {
  switch (status) {
    case 401: throw new Error('认证失败，请检查账号和坚果云第三方应用密码');
    case 403: throw new Error('没有访问权限，请检查坚果云授权目录');
    case 409: case 412: throw new Error('云端内容已变化，请重新同步');
    case 429: throw new Error('请求过于频繁，请稍后重试');
    case 507: throw new Error('坚果云空间不足');
    default: throw new Error('WebDAV 请求失败，HTTP ' + status);
  }
}

export function createDav(settings: AppSettings, request = send) {
  const url = settings.webdavUrl?.trim().replace(/\/+$/, '');
  const user = settings.webdavUser?.trim();
  if (!url || !user || !settings.webdavPassword) throw new Error('请填写 WebDAV 地址、账号和应用密码');
  if (!/^https?:\/\//i.test(url) || /[?#]/.test(url)) throw new Error('请检查 WebDAV 地址');
  const authorization = 'Basic ' + btoa(String.fromCharCode(...new TextEncoder().encode(user + ':' + settings.webdavPassword)));
  const root = url + '/WriterSync/';
  const call = (method: Request['method'], target: string, extra = {}) =>
    request({ method, url: target, authorization, ...extra });
  let ready = false;

  return {
    account: JSON.stringify([url, user]),
    async test() {
      const { status } = await call('PROPFIND', url + '/');
      if (status !== 207) fail(status);
    },
    async read(name: string, cachedTag?: string): Promise<RemoteFile | CachedFile | null> {
      const ifNoneMatch = strongTag(cachedTag);
      const { status, content, etag } = await call('GET', root + name, { ifNoneMatch });
      if (status === 304 && ifNoneMatch && (!etag || etag === ifNoneMatch)) {
        ready = true;
        return { unchanged: true, etag: ifNoneMatch };
      }
      if (status === 404) return null;
      if (status !== 200) fail(status);
      if (!content) throw new Error(name + ' 内容为空，已停止同步');
      ready = true;
      return { content, etag };
    },
    async write(name: string, content: string, previous: RemoteFile | CachedFile | null) {
      if (!ready) {
        const { status } = await call('MKCOL', root);
        if (![201, 405].includes(status)) fail(status);
        ready = true;
      }
      // Weak ETags cannot be used for If-Match. Recheck the bytes on servers
      // that don't provide a strong ETag before replacing an existing file.
      const etag = strongTag(previous?.etag);
      if (previous && !etag) {
        const current = await this.read(name);
        if (!current || !('content' in current) || !('content' in previous) || current.content !== previous.content) fail(412);
      }
      const result = await call('PUT', root + name, { content, create: !previous, etag });
      if (![200, 201, 204].includes(result.status)) fail(result.status);
      return strongTag(result.etag);
    },
  };
}

export type Dav = ReturnType<typeof createDav>;
