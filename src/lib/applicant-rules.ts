import type { Gender } from '@/types';
import { normalizeEgyptianMobile } from './egypt/mobile';
import {
  ageOn,
  cairoToday,
  governorateName,
  parseNationalId,
  type NationalIdError,
  type ParsedNationalId,
} from './egypt/national-id';

/**
 * Validation rules for a courier application, shared by the form (instant feedback) and the
 * API (the real check). Messages are user-facing Arabic.
 */

/** Delivery work and a motorcycle license both need 18+. One constant to change if a company differs. */
export const MIN_APPLICANT_AGE = 18;

export const PASSWORD_MIN_LENGTH = 4;
export const PASSWORD_MAX_LENGTH = 64;

export const NATIONAL_ID_MESSAGES: Record<NationalIdError | 'required' | 'underage', string> = {
  required: 'اكتب رقمك القومي',
  format: 'الرقم القومي يتكون من 14 رقمًا بالضبط',
  century: 'الرقم القومي يبدأ بالرقم 2 أو 3',
  date: 'تاريخ الميلاد في هذا الرقم غير موجود. راجع الأرقام من البطاقة',
  future: 'تاريخ الميلاد في هذا الرقم بعد اليوم. راجع الأرقام من البطاقة',
  underage: `يجب ألا يقل السن عن ${MIN_APPLICANT_AGE} عامًا للعمل كمندوب توصيل`,
};

export type NationalIdCheck =
  | { ok: true; id: ParsedNationalId; age: number; governorate: string | null }
  | { ok: false; message: string };

export function checkNationalId(raw: string, now: Date = new Date()): NationalIdCheck {
  if (!raw.trim()) return { ok: false, message: NATIONAL_ID_MESSAGES.required };
  const parsed = parseNationalId(raw, now);
  if (!parsed.ok) return { ok: false, message: NATIONAL_ID_MESSAGES[parsed.error] };
  const age = ageOn(parsed.id.birthDate, cairoToday(now));
  if (age < MIN_APPLICANT_AGE) return { ok: false, message: NATIONAL_ID_MESSAGES.underage };
  return { ok: true, id: parsed.id, age, governorate: governorateName(parsed.id.governorateCode) };
}

export function normalizeFullName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export function fullNameError(name: string): string | null {
  const clean = normalizeFullName(name);
  if (!clean) return 'اكتب اسمك كما هو في البطاقة';
  if (clean.length > 80) return 'الاسم أطول من المسموح';
  if (clean.split(' ').length < 2) return 'اكتب اسمك الأول واسم العائلة على الأقل';
  return null;
}

export function phoneError(raw: string): string | null {
  if (!raw.trim()) return 'اكتب رقم موبايلك';
  return normalizeEgyptianMobile(raw) ? null : 'رقم موبايل مصري من 11 رقمًا يبدأ بـ 010 أو 011 أو 012 أو 015';
}

export function passwordError(password: string): string | null {
  if (password.trim().length < PASSWORD_MIN_LENGTH) return `${PASSWORD_MIN_LENGTH} أحرف أو أرقام على الأقل`;
  if (password.length > PASSWORD_MAX_LENGTH) return 'كلمة المرور أطول من المسموح';
  return null;
}

export const GENDER_LABELS: Record<Gender, string> = { male: 'ذكر', female: 'أنثى' };

/** "36 سنة", "5 سنوات", "سنتان"… */
export function formatAge(age: number): string {
  if (age === 1) return 'سنة واحدة';
  if (age === 2) return 'سنتان';
  if (age >= 3 && age <= 10) return `${age} سنوات`;
  return `${age} سنة`;
}

/** "1 يناير 1990" from YYYY-MM-DD, with Western digits. */
export function formatIsoDate(isoDate: string, month: 'long' | 'short' = 'long'): string {
  const [year, monthNumber, day] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(year, monthNumber - 1, day)).toLocaleDateString('ar-EG-u-nu-latn', {
    day: 'numeric',
    month,
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** "29901011234567" → "2 990101 01 2345 67"-style groups that match the ID's anatomy. */
export function formatNationalId(digits: string): string {
  const groups = [1, 6, 2, 4, 1];
  const parts: string[] = [];
  let index = 0;
  for (const size of groups) {
    if (index >= digits.length) break;
    parts.push(digits.slice(index, index + size));
    index += size;
  }
  return parts.join(' ');
}
