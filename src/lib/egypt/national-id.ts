import type { Gender } from '@/types';
import { toWesternDigits } from './digits';

/**
 * Egyptian national ID, 14 digits (ported from Couriers System `src/lib/egypt/national-id.ts`):
 *   1      century of birth: 2 = 1900s, 3 = 2000s
 *   2–7    birth date YYMMDD
 *   8–9    governorate where the birth was registered ("88" = born abroad)
 *   10–13  sequence; the 13th digit is the gender (odd = male, even = female)
 *   14     check digit
 * Pure: no I/O, so the form (live preview) and the API (final check) share it.
 */

export interface ParsedNationalId {
  value: string;
  /** YYYY-MM-DD */
  birthDate: string;
  gender: Gender;
  /** Digits 8-9. */
  governorateCode: string;
  /** The 14th digit differs from the usual rule: a soft warning, never a rejection. */
  checkDigitMismatch: boolean;
}

export type NationalIdError = 'format' | 'century' | 'date' | 'future';

export type NationalIdResult = { ok: true; id: ParsedNationalId } | { ok: false; error: NationalIdError };

export const NATIONAL_ID_LENGTH = 14;

const WEIGHTS = [2, 7, 6, 5, 4, 3, 2, 7, 6, 5, 4, 3, 2] as const;

/**
 * The check digit of the first 13 digits by the commonly cited weighted mod-11 rule.
 * No official algorithm is published, so a mismatch is only ever a warning.
 */
export function nationalIdCheckDigit(first13: string): number {
  let sum = 0;
  for (let index = 0; index < WEIGHTS.length; index += 1) {
    sum += Number(first13[index]) * WEIGHTS[index];
  }
  return (11 - (sum % 11)) % 10;
}

/** Today's date in Africa/Cairo as YYYY-MM-DD. */
export function cairoToday(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: 'year' | 'month' | 'day') => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

const pad2 = (value: number) => String(value).padStart(2, '0');

function centuryOf(digit: string | undefined): 1900 | 2000 | null {
  return digit === '2' ? 1900 : digit === '3' ? 2000 : null;
}

/** The YYYY-MM-DD encoded in digits 1-7, or null when that date does not exist. */
function birthDateOf(first7: string): string | null {
  const century = centuryOf(first7[0]);
  if (century === null) return null;
  const year = century + Number(first7.slice(1, 3));
  const month = Number(first7.slice(3, 5));
  const day = Number(first7.slice(5, 7));
  const date = new Date(Date.UTC(year, month - 1, day));
  const real =
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
  return real ? `${year}-${pad2(month)}-${pad2(day)}` : null;
}

function genderOf(digit: string): Gender {
  return Number(digit) % 2 === 1 ? 'male' : 'female';
}

/**
 * Parses an ID typed with or without spaces and dashes, in Western or Arabic-Indic digits.
 * Rejects anything but 14 digits, an unknown century digit, an impossible date and a birth
 * date after today (Cairo).
 */
export function parseNationalId(raw: string, now: Date = new Date()): NationalIdResult {
  const value = toWesternDigits(raw.trim()).replace(/[\s-]/g, '');
  if (!/^\d{14}$/.test(value)) return { ok: false, error: 'format' };
  if (centuryOf(value[0]) === null) return { ok: false, error: 'century' };

  const birthDate = birthDateOf(value.slice(0, 7));
  if (!birthDate) return { ok: false, error: 'date' };
  if (birthDate > cairoToday(now)) return { ok: false, error: 'future' };

  return {
    ok: true,
    id: {
      value,
      birthDate,
      gender: genderOf(value[12]),
      governorateCode: value.slice(7, 9),
      checkDigitMismatch: nationalIdCheckDigit(value.slice(0, 13)) !== Number(value[13]),
    },
  };
}

/** What a partly typed ID already tells, for feedback while the applicant types. */
export interface NationalIdPreview {
  /** Up to 14 Western digits. */
  digits: string;
  /** Known from the 7th digit. */
  birthDate: string | null;
  /** Known from the 9th digit. */
  governorateCode: string | null;
  /** Known from the 13th digit. */
  gender: Gender | null;
  /** All 14 digits typed and readable. */
  complete: boolean;
  checkDigitMismatch: boolean;
  /** The first problem that can already be seen. */
  error: NationalIdError | null;
}

export function previewNationalId(raw: string, now: Date = new Date()): NationalIdPreview {
  const digits = toWesternDigits(raw).replace(/\D/g, '').slice(0, NATIONAL_ID_LENGTH);
  const preview: NationalIdPreview = {
    digits,
    birthDate: null,
    governorateCode: null,
    gender: null,
    complete: false,
    checkDigitMismatch: false,
    error: null,
  };
  if (digits.length === 0) return preview;
  if (centuryOf(digits[0]) === null) return { ...preview, error: 'century' };

  // The month is checkable as soon as it is typed.
  if (digits.length >= 5) {
    const month = Number(digits.slice(3, 5));
    if (month < 1 || month > 12) return { ...preview, error: 'date' };
  }
  if (digits.length < 7) return preview;

  const birthDate = birthDateOf(digits.slice(0, 7));
  if (!birthDate) return { ...preview, error: 'date' };
  if (birthDate > cairoToday(now)) return { ...preview, birthDate, error: 'future' };
  preview.birthDate = birthDate;

  if (digits.length >= 9) preview.governorateCode = digits.slice(7, 9);
  if (digits.length >= 13) preview.gender = genderOf(digits[12]);
  if (digits.length === NATIONAL_ID_LENGTH) {
    preview.complete = true;
    preview.checkDigitMismatch = nationalIdCheckDigit(digits.slice(0, 13)) !== Number(digits[13]);
  }
  return preview;
}

/** Whole years between a birth date and a day, both YYYY-MM-DD. */
export function ageOn(birthDate: string, today: string): number {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age -= 1;
  return age;
}

/** Governorate codes (digits 8-9), from the Couriers System seed. */
export const GOVERNORATES: Readonly<Record<string, string>> = {
  '01': 'القاهرة',
  '02': 'الإسكندرية',
  '03': 'بورسعيد',
  '04': 'السويس',
  '11': 'دمياط',
  '12': 'الدقهلية',
  '13': 'الشرقية',
  '14': 'القليوبية',
  '15': 'كفر الشيخ',
  '16': 'الغربية',
  '17': 'المنوفية',
  '18': 'البحيرة',
  '19': 'الإسماعيلية',
  '21': 'الجيزة',
  '22': 'بني سويف',
  '23': 'الفيوم',
  '24': 'المنيا',
  '25': 'أسيوط',
  '26': 'سوهاج',
  '27': 'قنا',
  '28': 'أسوان',
  '29': 'الأقصر',
  '31': 'البحر الأحمر',
  '32': 'الوادي الجديد',
  '33': 'مطروح',
  '34': 'شمال سيناء',
  '35': 'جنوب سيناء',
  '88': 'خارج الجمهورية',
};

export function governorateName(code: string | null | undefined): string | null {
  return code ? (GOVERNORATES[code] ?? null) : null;
}
