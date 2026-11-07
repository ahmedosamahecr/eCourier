/**
 * Input rules for the platform console, shared by /api/admin routes and the /admin forms. Pure:
 * imports only sibling modules (with .ts extensions, for node --test). Messages are Arabic because
 * they are shown to operators.
 */
import { isPlatformRole, type PlatformRole } from './permissions.ts';

export interface FieldProblem {
  field: string;
  message: string;
}

export type Read<T> = { ok: true; value: T } | { ok: false; error: FieldProblem };

const fail = (field: string, message: string): { ok: false; error: FieldProblem } => ({ ok: false, error: { field, message } });

// ---------------- Reasons (every high-impact action, design.md D15) ----------------
export const REASON_MIN = 5;
export const REASON_MAX = 300;

export function normalizeReason(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function reasonProblem(raw: unknown): string | null {
  const reason = typeof raw === 'string' ? normalizeReason(raw) : '';
  if (reason.length < REASON_MIN) return `اكتب سبب الإجراء (${REASON_MIN} أحرف على الأقل)`;
  if (reason.length > REASON_MAX) return 'السبب أطول من المسموح';
  return null;
}

export function readReason(raw: unknown): Read<string> {
  const problem = reasonProblem(raw);
  return problem ? fail('reason', problem) : { ok: true, value: normalizeReason(raw as string) };
}

// ---------------- Operator accounts ----------------
export const ADMIN_PASSWORD_MIN_LENGTH = 12;
export const ADMIN_PASSWORD_MAX_LENGTH = 128;
/** One-time passwords issued to operators are longer than the minimum they may choose. */
export const ADMIN_INITIAL_PASSWORD_LENGTH = 16;

export function adminPasswordProblem(password: string): string | null {
  if (password.length < ADMIN_PASSWORD_MIN_LENGTH) return `كلمة المرور ${ADMIN_PASSWORD_MIN_LENGTH} حرفًا على الأقل`;
  if (password.length > ADMIN_PASSWORD_MAX_LENGTH) return 'كلمة المرور أطول من المسموح';
  if (!/\d/.test(password) || !/[^\d]/.test(password)) return 'كلمة المرور يجب أن تحتوي على حروف وأرقام';
  return null;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeOperatorEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function operatorEmailProblem(raw: string): string | null {
  const email = normalizeOperatorEmail(raw);
  if (!email) return 'البريد الإلكتروني مطلوب';
  if (email.length > 160 || !EMAIL_PATTERN.test(email)) return 'بريد إلكتروني غير صحيح';
  return null;
}

export function normalizeOperatorName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function operatorNameProblem(raw: string): string | null {
  const name = normalizeOperatorName(raw);
  if (name.length < 3) return 'اكتب الاسم (3 أحرف على الأقل)';
  if (name.length > 80) return 'الاسم أطول من المسموح';
  return null;
}

export interface NewOperatorInput {
  name: string;
  email: string;
  role: PlatformRole;
}

export function readNewOperator(body: unknown): Read<NewOperatorInput> {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const name = typeof b.name === 'string' ? b.name : '';
  const email = typeof b.email === 'string' ? b.email : '';
  const nameIssue = operatorNameProblem(name);
  if (nameIssue) return fail('name', nameIssue);
  const emailIssue = operatorEmailProblem(email);
  if (emailIssue) return fail('email', emailIssue);
  if (!isPlatformRole(b.role)) return fail('role', 'اختر دور المشغّل');
  return { ok: true, value: { name: normalizeOperatorName(name), email: normalizeOperatorEmail(email), role: b.role } };
}

export interface OperatorPatch {
  name?: string;
  role?: PlatformRole;
  is_active?: boolean;
}

/** Only known keys, each validated when present. A reason is required when access changes (role, is_active). */
export function readOperatorPatch(body: unknown): Read<{ patch: OperatorPatch; reason: string | null }> {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const patch: OperatorPatch = {};
  if ('name' in b) {
    const issue = operatorNameProblem(typeof b.name === 'string' ? b.name : '');
    if (issue) return fail('name', issue);
    patch.name = normalizeOperatorName(b.name as string);
  }
  if ('role' in b) {
    if (!isPlatformRole(b.role)) return fail('role', 'دور غير معروف');
    patch.role = b.role;
  }
  if ('is_active' in b) {
    if (typeof b.is_active !== 'boolean') return fail('is_active', 'قيمة غير صالحة');
    patch.is_active = b.is_active;
  }
  if (Object.keys(patch).length === 0) return fail('body', 'لا يوجد ما يُحدَّث');
  const touchesAccess = patch.role !== undefined || patch.is_active !== undefined;
  if (!touchesAccess) return { ok: true, value: { patch, reason: null } };
  const reason = readReason(b.reason);
  return reason.ok ? { ok: true, value: { patch, reason: reason.value } } : reason;
}
