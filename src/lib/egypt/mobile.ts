import { toWesternDigits } from './digits.ts';

/**
 * An Egyptian mobile number, `01[0125]` + 8 digits, written locally (`0...`), with `+20`, `0020`
 * or `20`, or as the bare 10 digits. Captures those 10 digits.
 */
const EGYPTIAN_MOBILE = /^(?:\+20|0020|20|0)?(1[0125]\d{8})$/;

/**
 * The stored form of an Egyptian mobile number: the local 11 digits `01XXXXXXXXX`.
 * Spaces, dashes, brackets and Arabic-Indic digits are accepted. Null for anything else.
 */
export function normalizeEgyptianMobile(raw: string): string | null {
  const match = EGYPTIAN_MOBILE.exec(toWesternDigits(raw.trim()).replace(/[\s\-()]/g, ''));
  return match ? `0${match[1]}` : null;
}

/** `https://wa.me/...` for a stored local number. */
export function whatsappLink(localMobile: string): string {
  return `https://wa.me/2${localMobile}`;
}
