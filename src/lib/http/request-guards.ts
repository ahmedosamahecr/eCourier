/**
 * Guards for route handlers that accept uploads (ported from Couriers System `src/lib/http/request-guards.ts`).
 */

/**
 * True when the request was sent by a page of this site: with an Origin header its host must be
 * this host; without one, Sec-Fetch-Site must say same-origin. Stops other sites from posting
 * forms (and files) into the API.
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

/** Parses a size-limited multipart body. Throws BodyTooLarge, or Error for anything unreadable. */
export async function readMultipartForm(request: Request, limit: number): Promise<FormData> {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().startsWith('multipart/form-data')) throw new Error('not multipart');
  const body = await readLimitedBody(request, limit);
  return new Response(body, { headers: { 'content-type': contentType } }).formData();
}

/** The caller's IP as reported by the proxy, for rate limiting only. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  return forwarded?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'local';
}
