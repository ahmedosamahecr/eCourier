/**
 * Validation shared by the team API routes and the team form in the browser. No server imports.
 */
import { isSupervisorRole, type SupervisorRole } from './permissions';
import { normalizeEgyptianMobile } from '@/lib/egypt/mobile';

export interface FieldProblem {
  field: string;
  message: string;
}

export const NAME_MIN = 3;
export const NAME_MAX = 80;

/** Pragmatic email shape: one @, no spaces, a dot in the domain. Stored lowercase. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function nameProblem(raw: string): string | null {
  const name = normalizeName(raw);
  if (name.length < NAME_MIN) return 'اكتب اسم العضو (3 أحرف على الأقل)';
  if (name.length > NAME_MAX) return 'الاسم أطول من المسموح';
  return null;
}

export function emailProblem(raw: string): string | null {
  const email = normalizeEmail(raw);
  if (!email) return 'البريد الإلكتروني مطلوب لتسجيل الدخول';
  if (email.length > 160 || !EMAIL_PATTERN.test(email)) return 'بريد إلكتروني غير صحيح';
  return null;
}

export function phoneProblem(raw: string): string | null {
  return normalizeEgyptianMobile(raw) ? null : 'رقم موبايل مصري غير صحيح (11 رقمًا يبدأ بـ 01)';
}

export function roleProblem(value: unknown): string | null {
  return isSupervisorRole(value) ? null : 'اختر دور العضو';
}

export interface NewMemberInput {
  name: string;
  phone: string;
  email: string;
  role: SupervisorRole;
}

/** Validates a create payload; returns the normalized input or the first field problem. */
export function readNewMember(body: unknown): { ok: true; value: NewMemberInput } | { ok: false; error: FieldProblem } {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const name = typeof b.name === 'string' ? b.name : '';
  const phone = typeof b.phone === 'string' ? b.phone : '';
  const email = typeof b.email === 'string' ? b.email : '';
  const checks: [string, string | null][] = [
    ['name', nameProblem(name)],
    ['phone', phoneProblem(phone)],
    ['email', emailProblem(email)],
    ['role', roleProblem(b.role)],
  ];
  const failed = checks.find(([, problem]) => problem !== null);
  if (failed) return { ok: false, error: { field: failed[0], message: failed[1] as string } };
  return {
    ok: true,
    value: { name: normalizeName(name), phone: normalizeEgyptianMobile(phone) as string, email: normalizeEmail(email), role: b.role as SupervisorRole },
  };
}

export interface MemberPatch {
  name?: string;
  phone?: string;
  email?: string;
  role?: SupervisorRole;
  is_active?: boolean;
}

/** Validates an update payload: only known keys, each checked when present. */
export function readMemberPatch(body: unknown): { ok: true; value: MemberPatch } | { ok: false; error: FieldProblem } {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const patch: MemberPatch = {};
  if ('name' in b) {
    const problem = nameProblem(typeof b.name === 'string' ? b.name : '');
    if (problem) return { ok: false, error: { field: 'name', message: problem } };
    patch.name = normalizeName(b.name as string);
  }
  if ('phone' in b) {
    const problem = phoneProblem(typeof b.phone === 'string' ? b.phone : '');
    if (problem) return { ok: false, error: { field: 'phone', message: problem } };
    patch.phone = normalizeEgyptianMobile(b.phone as string) as string;
  }
  if ('email' in b) {
    const problem = emailProblem(typeof b.email === 'string' ? b.email : '');
    if (problem) return { ok: false, error: { field: 'email', message: problem } };
    patch.email = normalizeEmail(b.email as string);
  }
  if ('role' in b) {
    const problem = roleProblem(b.role);
    if (problem) return { ok: false, error: { field: 'role', message: problem } };
    patch.role = b.role as SupervisorRole;
  }
  if ('is_active' in b) {
    if (typeof b.is_active !== 'boolean') return { ok: false, error: { field: 'is_active', message: 'قيمة غير صالحة' } };
    patch.is_active = b.is_active;
  }
  if (Object.keys(patch).length === 0) return { ok: false, error: { field: 'body', message: 'لا يوجد ما يُحدَّث' } };
  return { ok: true, value: patch };
}
