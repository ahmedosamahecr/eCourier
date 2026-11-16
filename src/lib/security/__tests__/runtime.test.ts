import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createAdminToken } from '../signing.ts';
import { demoDataForbidden, isProductionRuntime, secureSessionCookies } from '../runtime.ts';

const env = process.env as Record<string, string | undefined>;
const original = {
  APP_SECRET: env.APP_SECRET,
  NODE_ENV: env.NODE_ENV,
  VERCEL: env.VERCEL,
  VERCEL_ENV: env.VERCEL_ENV,
  NEXT_PHASE: env.NEXT_PHASE,
  ALLOW_DEMO_DATA: env.ALLOW_DEMO_DATA,
  NEXT_PUBLIC_DATA_SOURCE: env.NEXT_PUBLIC_DATA_SOURCE,
  NEXT_PUBLIC_SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: env.SUPABASE_SERVICE_ROLE_KEY,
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
  restore('NEXT_PHASE');
  restore('ALLOW_DEMO_DATA');
  restore('NEXT_PUBLIC_DATA_SOURCE');
  restore('NEXT_PUBLIC_SUPABASE_URL');
  restore('SUPABASE_SERVICE_ROLE_KEY');
});

type ConfigFactory = (phase: string) => unknown;
const loadConfig = async (): Promise<ConfigFactory> => (await import('../../../../next.config.mjs')).default as ConfigFactory;
const PHASE_SERVER = 'phase-production-server';
const PHASE_BUILD = 'phase-production-build';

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

  it('refuses direct next start configuration without APP_SECRET', async () => {
    env.NODE_ENV = 'production';
    delete env.APP_SECRET;
    const config = await loadConfig();
    assert.throws(() => config(PHASE_SERVER), /APP_SECRET/);
  });

  it('refuses to start production on the demo data source', async () => {
    env.NODE_ENV = 'production';
    env.APP_SECRET = 'x'.repeat(32);
    delete env.ALLOW_DEMO_DATA;
    const config = await loadConfig();
    delete env.NEXT_PUBLIC_DATA_SOURCE;
    assert.throws(() => config(PHASE_SERVER), /NEXT_PUBLIC_DATA_SOURCE/);
    env.NEXT_PUBLIC_DATA_SOURCE = 'supabse';
    assert.throws(() => config(PHASE_SERVER), /NEXT_PUBLIC_DATA_SOURCE/);
    env.NEXT_PUBLIC_DATA_SOURCE = 'supabase';
    delete env.SUPABASE_SERVICE_ROLE_KEY;
    env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    assert.throws(() => config(PHASE_SERVER), /SUPABASE_SERVICE_ROLE_KEY/);
    env.SUPABASE_SERVICE_ROLE_KEY = 'service-role';
    assert.doesNotThrow(() => config(PHASE_SERVER));
    delete env.NEXT_PUBLIC_DATA_SOURCE;
    env.ALLOW_DEMO_DATA = '1';
    assert.doesNotThrow(() => config(PHASE_SERVER));
  });

  it('fails a Vercel production build on the demo data source, but not a local build', async () => {
    delete env.NEXT_PUBLIC_DATA_SOURCE;
    delete env.ALLOW_DEMO_DATA;
    const config = await loadConfig();
    delete env.VERCEL_ENV;
    assert.doesNotThrow(() => config(PHASE_BUILD));
    env.VERCEL_ENV = 'production';
    assert.throws(() => config(PHASE_BUILD), /NEXT_PUBLIC_DATA_SOURCE/);
  });

  it('forbids the in-memory demo store on a production server only', () => {
    delete env.ALLOW_DEMO_DATA;
    delete env.NEXT_PHASE;
    delete env.VERCEL_ENV;
    env.NODE_ENV = 'development';
    assert.equal(demoDataForbidden(), false);
    env.NODE_ENV = 'production';
    assert.equal(demoDataForbidden(), true);
    env.NEXT_PHASE = 'phase-production-build';
    assert.equal(demoDataForbidden(), false);
    delete env.NEXT_PHASE;
    env.ALLOW_DEMO_DATA = '1';
    assert.equal(demoDataForbidden(), false);
  });
});
