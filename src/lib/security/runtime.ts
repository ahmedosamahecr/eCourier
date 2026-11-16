/** Runtime checks shared by signing and every session cookie writer. */
export function isProductionRuntime(): boolean {
  return process.env['VERCEL_ENV'] === 'production' || process.env['NODE_ENV'] === 'production';
}

/** Vercel previews are HTTPS too, so all deployed session cookies must be Secure. */
export function secureSessionCookies(): boolean {
  return isProductionRuntime() || process.env['VERCEL'] === '1';
}

/** Opt-in for running the in-memory demo data on a production server (local `next start` demos). */
export const ALLOW_DEMO_DATA_VAR = 'ALLOW_DEMO_DATA';

/**
 * True when a production server must not fall back to the in-memory demo store: that store is
 * seeded with published demo passwords and keeps rate limits and files per process. `next build`
 * still prerenders with it, and ALLOW_DEMO_DATA=1 keeps an explicit local demo possible.
 */
export function demoDataForbidden(): boolean {
  if (process.env['NEXT_PHASE'] === 'phase-production-build') return false;
  if (process.env[ALLOW_DEMO_DATA_VAR] === '1') return false;
  return isProductionRuntime();
}
