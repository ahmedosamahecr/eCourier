import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { BodyTooLarge, clientIp, isSameOriginRequest, readLimitedBody } from '../request-guards.ts';

const env = process.env as Record<string, string | undefined>;
const SITE_VARS = ['NEXT_PUBLIC_SITE_URL', 'VERCEL_URL', 'VERCEL_BRANCH_URL'] as const;
const originalEnv = Object.fromEntries(SITE_VARS.map((name) => [name, env[name]]));

afterEach(() => {
  for (const name of SITE_VARS) {
    if (originalEnv[name] === undefined) delete env[name];
    else env[name] = originalEnv[name];
  }
});

const request = (headers: Record<string, string>) => new Request('https://app.example/api/x', { headers });

describe('clientIp', () => {
  it('prefers the platform headers over anything the client can set', () => {
    assert.equal(
      clientIp(request({ 'x-vercel-forwarded-for': '203.0.113.9', 'x-forwarded-for': '1.1.1.1', 'x-real-ip': '2.2.2.2' })),
      '203.0.113.9'
    );
    assert.equal(clientIp(request({ 'x-real-ip': '2.2.2.2', 'x-forwarded-for': '1.1.1.1' })), '2.2.2.2');
  });

  it('takes the entry the nearest proxy appended, not the one the client chose', () => {
    // A client sending "x-forwarded-for: spoofed" cannot change the address the proxy appends.
    assert.equal(clientIp(request({ 'x-forwarded-for': '9.9.9.9, 203.0.113.9' })), '203.0.113.9');
    assert.equal(clientIp(request({ 'x-forwarded-for': '203.0.113.9' })), '203.0.113.9');
    assert.equal(clientIp(request({})), 'local');
  });
});

describe('isSameOriginRequest', () => {
  it('accepts the hosts Vercel assigns to a preview deployment, and nothing else', () => {
    env.NEXT_PUBLIC_SITE_URL = 'https://app.example';
    env.VERCEL_URL = 'ecourier-abc123-team.vercel.app';
    env.VERCEL_BRANCH_URL = 'ecourier-git-fix-team.vercel.app';
    assert.equal(isSameOriginRequest(request({ origin: 'https://app.example' })), true);
    assert.equal(isSameOriginRequest(request({ origin: 'https://ecourier-abc123-team.vercel.app' })), true);
    assert.equal(isSameOriginRequest(request({ origin: 'https://ecourier-git-fix-team.vercel.app' })), true);
    assert.equal(
      isSameOriginRequest(request({ origin: 'https://evil.vercel.app', host: 'evil.vercel.app', 'x-forwarded-host': 'evil.vercel.app' })),
      false
    );
  });

  it('matches the configured site host, ignoring a forged forwarded host', () => {
    env.NEXT_PUBLIC_SITE_URL = 'https://app.example';
    assert.equal(isSameOriginRequest(request({ origin: 'https://app.example' })), true);
    assert.equal(isSameOriginRequest(request({ origin: 'https://evil.example', 'x-forwarded-host': 'evil.example' })), false);
    assert.equal(isSameOriginRequest(request({ origin: 'https://evil.example', host: 'evil.example' })), false);
  });

  it('falls back to the request host when no site URL is configured', () => {
    delete env.NEXT_PUBLIC_SITE_URL;
    assert.equal(isSameOriginRequest(request({ origin: 'http://localhost:3000', host: 'localhost:3000' })), true);
    assert.equal(isSameOriginRequest(request({ origin: 'http://other:3000', host: 'localhost:3000' })), false);
    assert.equal(isSameOriginRequest(request({ origin: 'not a url' })), false);
  });

  it('without an Origin header requires Sec-Fetch-Site: same-origin', () => {
    assert.equal(isSameOriginRequest(request({ 'sec-fetch-site': 'same-origin' })), true);
    assert.equal(isSameOriginRequest(request({ 'sec-fetch-site': 'cross-site' })), false);
    assert.equal(isSameOriginRequest(request({})), false);
  });
});

describe('readLimitedBody', () => {
  const post = (body: string) => new Request('https://app.example/api/x', { method: 'POST', body });

  it('reads a body within the limit and refuses a larger one', async () => {
    assert.equal(new TextDecoder().decode(await readLimitedBody(post('hello'), 100)), 'hello');
    await assert.rejects(() => readLimitedBody(post('x'.repeat(200)), 100), BodyTooLarge);
  });
});
