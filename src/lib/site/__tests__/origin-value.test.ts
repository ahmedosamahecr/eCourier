import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolvePublicSiteOrigin, type PublicOriginEnvironment } from '../origin-value.ts';

const localMock: PublicOriginEnvironment = { dataSource: 'mock', vercel: undefined };
const deployedMock: PublicOriginEnvironment = { dataSource: 'mock', vercel: '1' };
const supabase: PublicOriginEnvironment = { dataSource: 'supabase', vercel: undefined };

describe('public site origin', () => {
  it('normalizes valid HTTPS origins and local mock HTTP origins', () => {
    assert.equal(resolvePublicSiteOrigin('https://ecourier.example', supabase), 'https://ecourier.example');
    assert.equal(resolvePublicSiteOrigin('https://ecourier.example/', deployedMock), 'https://ecourier.example');
    assert.equal(resolvePublicSiteOrigin('http://localhost:3107', localMock), 'http://localhost:3107');
    assert.equal(resolvePublicSiteOrigin('http://127.0.0.1:3107/', localMock), 'http://127.0.0.1:3107');
    assert.equal(resolvePublicSiteOrigin('http://[::1]:3107', localMock), 'http://[::1]:3107');
  });

  it('uses a local fallback only for local mock execution', () => {
    assert.equal(resolvePublicSiteOrigin(undefined, localMock), 'http://localhost:3000');
    assert.equal(resolvePublicSiteOrigin('', localMock), 'http://localhost:3000');
    assert.throws(() => resolvePublicSiteOrigin(undefined, deployedMock), /Public site origin is not configured correctly/);
    assert.throws(() => resolvePublicSiteOrigin(undefined, supabase), /Public site origin is not configured correctly/);
  });

  it('rejects malformed, ambiguous, credentialed, or non-origin input without echoing it', () => {
    const invalid = [
      ' https://ecourier.example',
      'https://ecourier.example ',
      'https://user:pass@ecourier.example',
      'https://ecourier.example/path',
      'https://ecourier.example/?query=1',
      'https://ecourier.example/#fragment',
      '//ecourier.example',
      'ftp://ecourier.example',
      'not a url',
      `https://ecourier.example/${'x'.repeat(2_048)}`,
      'https://ecourier.example\0ignored',
    ];
    for (const value of invalid) {
      assert.throws(
        () => resolvePublicSiteOrigin(value, localMock),
        (error: unknown) => error instanceof Error && error.message === 'Public site origin is not configured correctly',
        value.slice(0, 80)
      );
    }
  });

  it('rejects remote or deployed HTTP origins', () => {
    assert.throws(() => resolvePublicSiteOrigin('http://ecourier.example', localMock));
    assert.throws(() => resolvePublicSiteOrigin('http://localhost:3000', deployedMock));
    assert.throws(() => resolvePublicSiteOrigin('http://127.0.0.1:3000', supabase));
  });
});
