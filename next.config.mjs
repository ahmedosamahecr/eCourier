import { PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from 'next/constants.js';

/**
 * Headers for every response. No script CSP yet (Next 14 inlines bootstrap scripts), but framing,
 * plugins, base and form targets are locked down. Same-origin framing stays allowed for the
 * website editor's live preview (src/components/admin/site/PageEditor.tsx).
 */
const securityHeaders = [
  { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()' },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // next/image is not used (every image is served by our own routes), so no remote host is
  // allowed: a wildcard would turn /_next/image into an open image proxy.
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

const generateSecret = 'node -e "console.log(require(\'node:crypto\').randomBytes(48).toString(\'base64url\'))"';

/** A production deployment must persist to Supabase; the demo store has published passwords. */
function assertProductionDataSource() {
  if (process.env.ALLOW_DEMO_DATA === '1') return;
  const source = (process.env.NEXT_PUBLIC_DATA_SOURCE ?? '').trim().toLowerCase();
  if (source !== 'supabase') {
    throw new Error('NEXT_PUBLIC_DATA_SOURCE must be "supabase" in production (set ALLOW_DEMO_DATA=1 only for a local demo).');
  }
  if (!(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in production.');
  }
}

/**
 * next start loads env files before evaluating this configuration. Refuse to start before serving
 * a request when production would use a weak signing key or the demo data. A Vercel production
 * build fails early for the same reasons, before anything is deployed.
 */
export default function config(phase) {
  if (phase === PHASE_PRODUCTION_SERVER) {
    const secret = process.env.APP_SECRET ?? '';
    if (secret.length < 32) {
      throw new Error(`APP_SECRET is required in production and must contain at least 32 characters. Generate one with: ${generateSecret}`);
    }
    assertProductionDataSource();
  }
  if (phase === PHASE_PRODUCTION_BUILD && process.env.VERCEL_ENV === 'production') {
    assertProductionDataSource();
  }
  return nextConfig;
}
