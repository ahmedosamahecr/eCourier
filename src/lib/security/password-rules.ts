/**
 * Portal password and username rules, shared by the API routes and the browser forms. No imports,
 * so client components can use them; hashing lives in password.ts (node:crypto).
 */

export const PORTAL_PASSWORD_MIN_LENGTH = 8;
export const PORTAL_PASSWORD_MAX_LENGTH = 64;

export function portalPasswordError(password: string): string | null {
  if (password.length < PORTAL_PASSWORD_MIN_LENGTH) return `كلمة المرور ${PORTAL_PASSWORD_MIN_LENGTH} أحرف على الأقل`;
  if (password.length > PORTAL_PASSWORD_MAX_LENGTH) return 'كلمة المرور أطول من المسموح';
  if (!/\d/.test(password) || !/[^\d]/.test(password)) return 'كلمة المرور يجب أن تحتوي على حروف وأرقام';
  return null;
}

/**
 * Portal usernames: 4 to 24 lowercase Latin letters, digits, dots and underscores, starting with
 * a letter or digit. Stored lowercase; what the team types is normalized the same way.
 */
export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._]{3,23}$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function usernameError(raw: string): string | null {
  const value = normalizeUsername(raw);
  if (!value) return 'اكتب اسم المستخدم';
  if (!USERNAME_PATTERN.test(value)) return 'اسم المستخدم من 4 إلى 24 حرفًا لاتينيًا أو رقمًا أو نقطة أو شرطة سفلية';
  return null;
}

/** "#AMZ-1014" → "amz1014": a username the team can accept as is or edit. */
export function suggestUsername(applicationCode: string): string {
  return applicationCode.toLowerCase().replace(/[^a-z0-9]/g, '');
}
