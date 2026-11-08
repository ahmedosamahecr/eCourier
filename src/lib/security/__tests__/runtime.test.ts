import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { afterEach, describe, it } from 'node:test';
import { createAdminToken } from '../signing.ts';
import { isProductionRuntime, secureSessionCookies } from '../runtime.ts';

const env = process.env as Record<string, string | undefined>;
const original = {
  APP_SECRET: env.APP_SECRET,
  NODE_ENV: env.NODE_ENV,
  VERCEL: env.VERCEL,
  VERCEL_ENV: env.VERCEL_ENV,
};

function restore(name: keyof typeof original): void {
  const value = original[name];
  if (value === undefined) delete env[name];
  else env[name] = value;
}

afterEach(() => {
  restore('APP_SECRET');
  restore('NODE_ENV');
  restore('VERCEL');
  restore('VERCEL_ENV');
});

describe('production runtime guardrails', () => {
  it('fails closed instead of signing with a temporary production key', () => {
    env.NODE_ENV = 'production';
    delete env.APP_SECRET;
    assert.throws(() => createAdminToken('operator', 'hash'), /APP_SECRET/);
    env.APP_SECRET = 'short';
    assert.throws(() => createAdminToken('operator', 'hash'), /APP_SECRET/);
  });

  it('accepts a configured production key', () => {
    env.VERCEL_ENV = 'production';
    env.APP_SECRET = 'x'.repeat(32);
    assert.match(createAdminToken('operator', 'hash'), /^operator\./);
    assert.equal(isProductionRuntime(), true);
  });

  it('marks production and every Vercel deployment cookie Secure', () => {
    env.NODE_ENV = 'test';
    env.VERCEL = '1';
    assert.equal(secureSessionCookies(), true);
    delete env.VERCEL;
    assert.equal(secureSessionCookies(), false);
  });

  it('refuses direct next start configuration without APP_SECRET', () => {
    env.NODE_ENV = 'production';
    delete env.APP_SECRET;
    const require = createRequire(import.meta.url);
    const config = require('../../../../next.config.js') as (phase: string) => unknown;
    const { PHASE_PRODUCTION_SERVER } = require('next/constants') as { PHASE_PRODUCTION_SERVER: string };
    assert.throws(() => config(PHASE_PRODUCTION_SERVER), /APP_SECRET/);
  });
});
