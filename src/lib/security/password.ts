import { randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';

/**
 * Portal passwords: scrypt from node:crypto (no package to install), salted, stored as
 * `scrypt$<N>$<salt base64url>$<hash base64url>`. Verification is constant-time and a malformed
 * stored value verifies as false instead of throwing.
 */

const KEY_LENGTH = 32;
/** 2^15 work factor: about 30 ms on a laptop, enough for a weekly-use portal behind a rate limit. */
const COST = 32_768;
const PREFIX = 'scrypt';

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password.normalize('NFKC'), salt, KEY_LENGTH, { N: COST, maxmem: 64 * 1024 * 1024 });
  return `${PREFIX}$${COST}$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

export function verifyPassword(password: string, stored: string | null | undefined): boolean {
  if (!stored) return false;
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== PREFIX) return false;
  const cost = Number(parts[1]);
  if (!Number.isSafeInteger(cost) || cost < 1024 || cost > 1_048_576 || (cost & (cost - 1)) !== 0) return false;
  let salt: Buffer;
  let expected: Buffer;
  try {
    salt = Buffer.from(parts[2], 'base64url');
    expected = Buffer.from(parts[3], 'base64url');
  } catch {
    return false;
  }
  if (salt.length === 0 || expected.length !== KEY_LENGTH) return false;
  const actual = scryptSync(password.normalize('NFKC'), salt, KEY_LENGTH, { N: cost, maxmem: 64 * 1024 * 1024 });
  return timingSafeEqual(actual, expected);
}

/** Letters and digits without look-alikes (no 0/O, 1/l/I), so a password read over the phone survives. */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** A one-time password shown once to the team: 10 characters, at least one letter and one digit. */
export function generateInitialPassword(length = 10): string {
  for (;;) {
    let out = '';
    for (let index = 0; index < length; index += 1) out += ALPHABET[randomInt(ALPHABET.length)];
    if (/[a-zA-Z]/.test(out) && /\d/.test(out)) return out;
  }
}

// The rules (length, characters, username pattern) live in password-rules.ts so browser forms can
// import them without pulling in node:crypto; re-exported here for the server-side callers.
export {
  PORTAL_PASSWORD_MIN_LENGTH,
  PORTAL_PASSWORD_MAX_LENGTH,
  portalPasswordError,
  USERNAME_PATTERN,
  normalizeUsername,
  usernameError,
  suggestUsername,
} from './password-rules.ts';
