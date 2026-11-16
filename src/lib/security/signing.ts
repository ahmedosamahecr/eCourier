import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { isProductionRuntime } from './runtime.ts';

/**
 * HMAC-SHA256 signatures for two things (pattern from Couriers System `src/lib/storage/signed-url.ts`):
 *  - short-lived links to private document files, so a copied or logged link stops working;
 *  - the applicant session token issued by the tracking portal login, which authorizes uploads.
 *
 * Key: APP_SECRET (32+ characters). Development and tests may use one process-local random key.
 * Production fails closed instead of issuing values that another process cannot verify.
 */

const globalKey = globalThis as typeof globalThis & { __deliveryflowSigningKeyV1?: Buffer };

function signingKey(): Buffer {
  const configured = process.env['APP_SECRET'];
  if (configured && configured.length >= 32) return Buffer.from(configured, 'utf8');
  if (isProductionRuntime()) {
    throw new Error('APP_SECRET is required in production and must contain at least 32 characters.');
  }
  return (globalKey.__deliveryflowSigningKeyV1 ??= randomBytes(32));
}

function mac(message: string): string {
  return createHmac('sha256', signingKey()).update(message, 'utf8').digest('base64url');
}

function sameSignature(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const nowSeconds = (now: number) => Math.floor(now / 1000);

// ---------------- File links ----------------
export const FILE_LINK_TTL_SECONDS = 15 * 60;

export function signedFileUrl(fileId: string, ttlSeconds = FILE_LINK_TTL_SECONDS, now = Date.now()): string {
  const exp = nowSeconds(now) + ttlSeconds;
  const sig = mac(`file\u0000${fileId}\u0000${exp}`);
  return `/api/files/${encodeURIComponent(fileId)}?exp=${exp}&sig=${sig}`;
}

export function verifyFileSignature(fileId: string, exp: string | null, sig: string | null, now = Date.now()): boolean {
  if (!exp || !sig || !/^\d{1,12}$/.test(exp) || !/^[A-Za-z0-9_-]{43}$/.test(sig)) return false;
  const expiry = Number(exp);
  if (expiry <= nowSeconds(now)) return false;
  return sameSignature(sig, mac(`file\u0000${fileId}\u0000${expiry}`));
}

// ---------------- Applicant sessions ----------------
export const APPLICANT_SESSION_TTL_SECONDS = 2 * 60 * 60;

/** File links handed to an applicant: a bearer link to an identity document, so kept short. */
export const APPLICANT_FILE_LINK_TTL_SECONDS = 30 * 60;

/**
 * `<applicantId>.<exp>.<sig>`. The signature also covers the applicant's current password hash, so
 * a password reset by the team ends every open tracking session at once.
 */
export function createApplicantToken(applicantId: string, passwordHash: string, now = Date.now()): string {
  const payload = `${applicantId}.${nowSeconds(now) + APPLICANT_SESSION_TTL_SECONDS}`;
  return `${payload}.${mac(`applicant\u0000${payload}\u0000${passwordHash}`)}`;
}

/** The applicant id a tracking token claims, before verification (to load the applicant). */
export function applicantTokenSubject(token: string | null | undefined): string | null {
  return portalTokenSubject(token);
}

/** True when the token is unexpired and was signed for this applicant with this password hash. */
export function verifyApplicantToken(
  token: string | null | undefined,
  applicantId: string,
  passwordHash: string | null | undefined,
  now = Date.now()
): boolean {
  if (!token || !passwordHash || applicantTokenSubject(token) !== applicantId) return false;
  const [, exp, sig] = token.split('.');
  if (Number(exp) <= nowSeconds(now)) return false;
  return sameSignature(sig, mac(`applicant\u0000${applicantId}.${exp}\u0000${passwordHash}`));
}
// ---------------- Courier portal sessions ----------------
export const PORTAL_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
/**
 * `<applicantId>.<exp>.<sig>` kept in an HttpOnly cookie for 30 days. The signature also covers the
 * courier's current password hash, so changing the password signs every other device out.
 */
export function createPortalToken(applicantId: string, passwordHash: string, now = Date.now()): string {
  const payload = `${applicantId}.${nowSeconds(now) + PORTAL_SESSION_TTL_SECONDS}`;
  return `${payload}.${mac(`portal\u0000${payload}\u0000${passwordHash}`)}`;
}
/** The applicant id a portal token claims, before verification (to load the account it belongs to). */
export function portalTokenSubject(token: string | null | undefined): string | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [applicantId, exp] = parts;
  if (!/^[A-Za-z0-9-]{1,80}$/.test(applicantId) || !/^\d{1,12}$/.test(exp)) return null;
  return applicantId;
}
/** True when the token is unexpired and was signed for this applicant with this password hash. */
export function verifyPortalToken(token: string | null | undefined, applicantId: string, passwordHash: string | null | undefined, now = Date.now()): boolean {
  if (!token || !passwordHash || portalTokenSubject(token) !== applicantId) return false;
  const [, exp, sig] = token.split('.');
  if (Number(exp) <= nowSeconds(now)) return false;
  return sameSignature(sig, mac(`portal\u0000${applicantId}.${exp}\u0000${passwordHash}`));
}

// ---------------- Team (dashboard) sessions ----------------
export const STAFF_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
/**
 * `<supervisorId>.<exp>.<sig>` in an HttpOnly cookie for 7 days; same construction as the portal
 * token under its own scope word, so one can never be replayed as the other. The token carries the
 * id only: vendor, role and active flag are read from the repository on every request, so a
 * deactivated or demoted team member is stopped at once. Covering the password hash signs every
 * other device out on a password change.
 */
export function createStaffToken(supervisorId: string, passwordHash: string, now = Date.now()): string {
  const payload = `${supervisorId}.${nowSeconds(now) + STAFF_SESSION_TTL_SECONDS}`;
  return `${payload}.${mac(`staff\u0000${payload}\u0000${passwordHash}`)}`;
}
/** The supervisor id a staff token claims, before verification (to load the account it belongs to). */
export function staffTokenSubject(token: string | null | undefined): string | null {
  return portalTokenSubject(token);
}
/** True when the token is unexpired and was signed for this supervisor with this password hash. */
export function verifyStaffToken(token: string | null | undefined, supervisorId: string, passwordHash: string | null | undefined, now = Date.now()): boolean {
  if (!token || !passwordHash || staffTokenSubject(token) !== supervisorId) return false;
  const [, exp, sig] = token.split('.');
  if (Number(exp) <= nowSeconds(now)) return false;
  return sameSignature(sig, mac(`staff\u0000${supervisorId}.${exp}\u0000${passwordHash}`));
}

// ---------------- Platform operator sessions (/admin) ----------------
export const ADMIN_SESSION_TTL_SECONDS = 12 * 60 * 60;
/**
 * `<adminId>.<exp>.<sig>` under its own scope word, so it can never pass as a staff or portal token.
 * Covers the operator's password hash: a password change signs every other device out.
 */
export function createAdminToken(adminId: string, passwordHash: string, now = Date.now()): string {
  const payload = `${adminId}.${nowSeconds(now) + ADMIN_SESSION_TTL_SECONDS}`;
  return `${payload}.${mac(`admin\u0000${payload}\u0000${passwordHash}`)}`;
}
/** The operator id an admin token claims, before verification. */
export function adminTokenSubject(token: string | null | undefined): string | null {
  return portalTokenSubject(token);
}
export function verifyAdminToken(token: string | null | undefined, adminId: string, passwordHash: string | null | undefined, now = Date.now()): boolean {
  if (!token || !passwordHash || adminTokenSubject(token) !== adminId) return false;
  const [, exp, sig] = token.split('.');
  if (Number(exp) <= nowSeconds(now)) return false;
  return sameSignature(sig, mac(`admin\u0000${adminId}.${exp}\u0000${passwordHash}`));
}

// ---------------- Platform support sessions (read-only view of one tenant's /dashboard) ----------------
export const SUPPORT_SESSION_TTL_SECONDS = 30 * 60;
const SUPPORT_ID = /^[A-Za-z0-9-]{1,80}$/;

/** `<adminId>.<vendorId>.<exp>.<sig>`, signed with the operator's password hash and bound to one tenant. */
export function createSupportToken(adminId: string, vendorId: string, passwordHash: string, now = Date.now()): string {
  const payload = `${adminId}.${vendorId}.${nowSeconds(now) + SUPPORT_SESSION_TTL_SECONDS}`;
  return `${payload}.${mac(`support\u0000${payload}\u0000${passwordHash}`)}`;
}
/** The operator, tenant and expiry a support token claims, before verification. */
export function supportTokenClaims(token: string | null | undefined): { adminId: string; vendorId: string; exp: number } | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [adminId, vendorId, exp] = parts;
  if (!SUPPORT_ID.test(adminId) || !SUPPORT_ID.test(vendorId) || !/^\d{1,12}$/.test(exp)) return null;
  return { adminId, vendorId, exp: Number(exp) };
}
export function verifySupportToken(
  token: string | null | undefined,
  adminId: string,
  vendorId: string,
  passwordHash: string | null | undefined,
  now = Date.now()
): boolean {
  const claims = supportTokenClaims(token);
  if (!claims || !passwordHash || claims.adminId !== adminId || claims.vendorId !== vendorId) return false;
  if (claims.exp <= nowSeconds(now)) return false;
  const sig = (token as string).split('.')[3];
  return sameSignature(sig, mac(`support\u0000${adminId}.${vendorId}.${claims.exp}\u0000${passwordHash}`));
}
