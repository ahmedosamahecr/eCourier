/** Runtime checks shared by signing and every session cookie writer. */
export function isProductionRuntime(): boolean {
  return process.env['VERCEL_ENV'] === 'production' || process.env['NODE_ENV'] === 'production';
}

/** Vercel previews are HTTPS too, so all deployed session cookies must be Secure. */
export function secureSessionCookies(): boolean {
  return isProductionRuntime() || process.env['VERCEL'] === '1';
}
