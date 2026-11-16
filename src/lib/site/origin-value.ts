export interface PublicOriginEnvironment {
  dataSource: string | undefined;
  vercel: string | undefined;
}

const SAFE_ERROR = 'Public site origin is not configured correctly';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export function resolvePublicSiteOrigin(raw: string | undefined, environment: PublicOriginEnvironment): string {
  const localMock = (environment.dataSource ?? 'mock') === 'mock' && environment.vercel !== '1';
  if (raw === undefined || raw.trim() === '') {
    if (localMock) return 'http://localhost:3000';
    throw new Error(SAFE_ERROR);
  }
  if (raw !== raw.trim() || raw.length > 2_048 || raw.includes('\0')) throw new Error(SAFE_ERROR);

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(SAFE_ERROR);
  }

  const localHttp = url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname) && localMock;
  if (url.protocol !== 'https:' && !localHttp) throw new Error(SAFE_ERROR);
  if (url.username || url.password || url.search || url.hash) throw new Error(SAFE_ERROR);
  if (url.pathname !== '/' && url.pathname !== '') throw new Error(SAFE_ERROR);
  return url.origin;
}
