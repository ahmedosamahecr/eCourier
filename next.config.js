const { PHASE_PRODUCTION_SERVER } = require('next/constants');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [{ protocol: 'https', hostname: '**' }],
  },
};

/**
 * next start loads env files before evaluating this configuration. Refuse to start before serving
 * a request when production signing would otherwise use a missing or weak key.
 */
module.exports = (phase) => {
  if (phase === PHASE_PRODUCTION_SERVER) {
    const secret = process.env.APP_SECRET ?? '';
    if (secret.length < 32) {
      throw new Error(
        'APP_SECRET is required in production and must contain at least 32 characters. Generate one with: node -e "console.log(require(\'node:crypto\').randomBytes(48).toString(\'base64url\'))"'
      );
    }
  }
  return nextConfig;
};
