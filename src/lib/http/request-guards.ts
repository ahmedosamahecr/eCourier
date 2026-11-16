/**
 * Guards for route handlers that accept uploads (ported from Couriers System `src/lib/http/request-guards.ts`).
 */

function hostOf(url: string): string | null {
  const value = url.trim();
  if (!value) return null;
  try {
    return new URL(value.includes('://') ? value : `https://${value}`).host;
  } catch {
    return null;
  }
}

/**
 * The site's own hosts, when NEXT_PUBLIC_SITE_URL is configured: that domain plus the hosts Vercel
 * assigns to this deployment (VERCEL_URL, VERCEL_BRANCH_URL), so a preview deployment still accepts
 * its own pages. All come from the environment, never from the request.
 */
function configuredHosts(): string[] | null {
  const site = hostOf(process.env['NEXT_PUBLIC_SITE_URL'] ?? '');
  if (!site) return null;
  const hosts = [site];
  for (const name of ['VERCEL_URL', 'VERCEL_BRANCH_URL']) {
    const host = hostOf(process.env[name] ?? '');
    if (host && !hosts.includes(host)) hosts.push(host);
  }
  return hosts;
}

/**
 * True when the request was sent by a page of this site: with an Origin header its host must be
 * this host; without one, Sec-Fetch-Site must say same-origin. Stops other sites from posting
 * forms (and files) into the API.
 *
 * The accepted hosts are NEXT_PUBLIC_SITE_URL and this deployment's Vercel hosts when the site URL
 * is set, so a forged x-forwarded-host cannot widen the check; otherwise (development, preview deployments) the request's own host headers are
 * used, as the deployment URL is not known ahead of time.
 */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (origin) {
    let originHost: string;
    try {
      originHost = new URL(origin).host;
    } catch {
      return false;
    }
    const expected = configuredHosts();
    if (expected) return expected.includes(originHost);
    const hosts = [request.headers.get('host'), request.headers.get('x-forwarded-host')];
    return hosts.some((host) => host !== null && host === originHost);
  }
  return request.headers.get('sec-fetch-site') === 'same-origin';
}

export class BodyTooLarge extends Error {
  constructor() {
    super('request body too large');
  }
}

/**
 * The whole body, refusing more than `limit` bytes: a larger Content-Length before reading,
 * and a stream that grows past the limit (chunked uploads) as soon as it does.
 */
export async function readLimitedBody(request: Request, limit: number): Promise<Uint8Array> {
  const declared = Number(request.headers.get('content-length') ?? Number.NaN);
  if (Number.isFinite(declared) && declared > limit) throw new BodyTooLarge();
  if (!request.body) return new Uint8Array(0);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      throw new BodyTooLarge();
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

/** Largest JSON body any route accepts (the website editor's documents are the biggest). */
export const MAX_JSON_BYTES = 2 * 1024 * 1024;

/**
 * A JSON body, or null when the request has none, it is not JSON, or it is larger than `limit`
 * bytes (read as a stream, so an oversized body is refused without being buffered whole).
 */
export async function readJson(req: Request, limit = MAX_JSON_BYTES): Promise<unknown | null> {
  try {
    const bytes = await readLimitedBody(req, limit);
    if (bytes.byteLength === 0) return null;
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    return null;
  }
}

/** Parses a size-limited multipart body. Throws BodyTooLarge, or Error for anything unreadable. */
export async function readMultipartForm(request: Request, limit: number): Promise<FormData> {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().startsWith('multipart/form-data')) throw new Error('not multipart');
  const body = await readLimitedBody(request, limit);
  return new Response(body, { headers: { 'content-type': contentType } }).formData();
}

/**
 * The caller's IP for rate limiting only. Prefers the headers the platform proxy sets itself
 * (Vercel: x-vercel-forwarded-for, x-real-ip). For x-forwarded-for it takes the entry the nearest
 * proxy appended (the last one): the first entries are whatever the client chose to send, so
 * trusting them would let a client pick a fresh address for every request.
 */
export function clientIp(request: Request): string {
  const platform = request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
  if (platform) return platform;
  const real = request.headers.get('x-real-ip')?.trim();
  if (real) return real;
  const forwarded = request.headers.get('x-forwarded-for')?.split(',').map((part) => part.trim()).filter(Boolean);
  return forwarded?.at(-1) || 'local';
}
