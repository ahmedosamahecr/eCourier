/**
 * Input rules for the platform console, shared by /api/admin routes and the /admin forms. Pure:
 * imports only sibling modules (with .ts extensions, for node --test). Messages are Arabic because
 * they are shown to operators.
 */
import { isPlatformRole, type PlatformRole } from './permissions.ts';
import { parseEntitlementValues, type EntitlementValues } from './entitlements.ts';
import { COUPON_CODE_PATTERN, normalizeCouponCode, type BillingInterval, type CouponDiscount } from './coupons.ts';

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

// ---------------- Tenants ----------------
export const RESERVED_SLUGS = ['admin', 'api', 'dashboard', 'ecourier', 'support', 'www', 'login', 'static', 'assets'];
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

export function normalizeSlug(raw: string): string {
  return raw.trim().toLowerCase();
}

/** 3–40 lowercase Latin letters, digits and hyphens, starting and ending with a letter or digit. */
export function slugProblem(raw: string): string | null {
  const slug = normalizeSlug(raw);
  if (!SLUG_PATTERN.test(slug) || slug.includes('--')) return 'الرابط من 3 إلى 40 حرفًا لاتينيًا صغيرًا أو رقمًا أو شرطة، يبدأ وينتهي بحرف أو رقم';
  if (RESERVED_SLUGS.includes(slug)) return 'هذا الرابط محجوز للمنصة';
  return null;
}

export function companyNameProblem(raw: string): string | null {
  const name = normalizeOperatorName(raw);
  if (name.length < 3) return 'اكتب اسم الشركة (3 أحرف على الأقل)';
  if (name.length > 60) return 'اسم الشركة أطول من المسموح';
  return null;
}

export const THEME_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

/** Calendar date typed in a form, read as midnight UTC. */
export function readDateOnly(raw: unknown): string | null {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const time = Date.parse(`${raw}T00:00:00.000Z`);
  return Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== raw ? null : new Date(time).toISOString();
}

// ---------------- Money (integer piasters) ----------------
export const PRICE_MAX_PIASTERS = 10_000_000_00; // 10M EGP

export function isPiasters(value: unknown, { min = 0 }: { min?: number } = {}): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= PRICE_MAX_PIASTERS;
}

// ---------------- Plans ----------------
export interface PlanInput {
  code: string;
  name: string;
  description: string;
  monthly_price_piasters: number;
  annual_price_piasters: number;
  trial_days: number;
  entitlements: EntitlementValues;
  sort_order: number;
}

const PLAN_CODE = /^[a-z0-9-]{2,32}$/;

/** Create: every field is required except description and sort_order. Update (partial): known keys only; code is immutable. */
export function readPlanInput(body: unknown, partial: boolean): Read<Partial<PlanInput>> {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const out: Partial<PlanInput> = {};
  const has = (key: string) => key in b;
  if (!partial || has('code')) {
    if (partial) return fail('code', 'كود الباقة لا يتغير بعد إنشائها');
    const code = typeof b.code === 'string' ? b.code.trim().toLowerCase() : '';
    if (!PLAN_CODE.test(code)) return fail('code', 'الكود من 2 إلى 32 حرفًا لاتينيًا صغيرًا أو رقمًا أو شرطة');
    out.code = code;
  }
  if (!partial || has('name')) {
    const name = typeof b.name === 'string' ? normalizeOperatorName(b.name) : '';
    if (name.length < 2 || name.length > 40) return fail('name', 'اسم الباقة من 2 إلى 40 حرفًا');
    out.name = name;
  }
  if (has('description') || !partial) {
    const description = typeof b.description === 'string' ? b.description.trim() : '';
    if (description.length > 300) return fail('description', 'الوصف أطول من المسموح');
    out.description = description;
  }
  for (const key of ['monthly_price_piasters', 'annual_price_piasters'] as const) {
    if (!partial || has(key)) {
      if (!isPiasters(b[key])) return fail(key, 'اكتب سعرًا صحيحًا بالجنيه');
      out[key] = b[key] as number;
    }
  }
  if (!partial || has('trial_days')) {
    const days = b.trial_days;
    if (typeof days !== 'number' || !Number.isInteger(days) || days < 0 || days > 90) return fail('trial_days', 'أيام التجربة من 0 إلى 90');
    out.trial_days = days;
  }
  if (!partial || has('entitlements')) {
    const read = parseEntitlementValues(b.entitlements ?? {});
    if (!read.ok) return read;
    out.entitlements = read.value;
  }
  if (has('sort_order') || !partial) {
    const order = b.sort_order ?? 0;
    if (typeof order !== 'number' || !Number.isInteger(order) || order < 0 || order > 1000) return fail('sort_order', 'ترتيب غير صالح');
    out.sort_order = order;
  }
  return { ok: true, value: out };
}

// ---------------- Coupons ----------------
export interface CouponInput {
  code: string;
  description: string;
  discount: CouponDiscount;
  plan_ids: string[] | null;
  interval: BillingInterval | null;
  starts_at: string;
  ends_at: string | null;
  max_redemptions: number | null;
  once_per_tenant: boolean;
}

/** Dates arrive as YYYY-MM-DD; the end date is inclusive (stored as the start of the next day). */
export function readCouponInput(body: unknown): Read<CouponInput> {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const code = normalizeCouponCode(typeof b.code === 'string' ? b.code : '');
  if (!COUPON_CODE_PATTERN.test(code)) return fail('code', 'الكود من 3 إلى 24 حرفًا لاتينيًا أو رقمًا أو شرطة');
  const description = typeof b.description === 'string' ? b.description.trim() : '';
  if (description.length > 200) return fail('description', 'الوصف أطول من المسموح');
  let discount: CouponDiscount;
  if (b.discount_type === 'percent') {
    const percent = b.percent;
    if (typeof percent !== 'number' || !Number.isInteger(percent) || percent < 1 || percent > 100) return fail('percent', 'النسبة رقم صحيح من 1 إلى 100');
    discount = { type: 'percent', percent };
  } else if (b.discount_type === 'fixed') {
    if (!isPiasters(b.amount_piasters, { min: 1 })) return fail('amount_piasters', 'اكتب مبلغ الخصم بالجنيه');
    discount = { type: 'fixed', amount_piasters: b.amount_piasters as number };
  } else return fail('discount_type', 'اختر نوع الخصم');
  let plan_ids: string[] | null = null;
  if (b.plan_ids !== null && b.plan_ids !== undefined) {
    if (!Array.isArray(b.plan_ids) || b.plan_ids.length === 0 || !b.plan_ids.every((id) => typeof id === 'string')) return fail('plan_ids', 'اختر باقة واحدة على الأقل أو «كل الباقات»');
    plan_ids = [...new Set(b.plan_ids as string[])];
  }
  const interval = b.interval === 'monthly' || b.interval === 'annual' ? b.interval : null;
  if (b.interval !== null && b.interval !== undefined && interval === null) return fail('interval', 'فترة غير معروفة');
  const starts_at = readDateOnly(b.starts_on);
  if (!starts_at) return fail('starts_on', 'اختر تاريخ البداية');
  let ends_at: string | null = null;
  if (b.ends_on) {
    const end = readDateOnly(b.ends_on);
    if (!end) return fail('ends_on', 'تاريخ نهاية غير صالح');
    ends_at = new Date(Date.parse(end) + 24 * 60 * 60 * 1000).toISOString();
    if (Date.parse(ends_at) <= Date.parse(starts_at)) return fail('ends_on', 'النهاية يجب أن تكون بعد البداية');
  }
  let max_redemptions: number | null = null;
  if (b.max_redemptions !== null && b.max_redemptions !== undefined && b.max_redemptions !== '') {
    const max = b.max_redemptions;
    if (typeof max !== 'number' || !Number.isInteger(max) || max < 1 || max > 1_000_000) return fail('max_redemptions', 'حد الاستخدام رقم صحيح من 1');
    max_redemptions = max;
  }
  return { ok: true, value: { code, description, discount, plan_ids, interval, starts_at, ends_at, max_redemptions, once_per_tenant: b.once_per_tenant !== false } };
}

// ---------------- Payments ----------------
export const PLATFORM_PAYMENT_METHODS = ['vodafone_cash', 'instapay', 'bank_transfer', 'card', 'cash'] as const;

export interface PaymentInput {
  kind: 'payment' | 'failure';
  amount_piasters: number;
  payment_method: string;
  paid_at: string;
  reference: string | null;
  note: string | null;
  extend: boolean;
}

export function readPaymentInput(body: unknown, now: number): Read<PaymentInput> {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  if (b.kind !== 'payment' && b.kind !== 'failure') return fail('kind', 'نوع غير معروف');
  if (!isPiasters(b.amount_piasters, { min: 1 })) return fail('amount_piasters', 'اكتب المبلغ بالجنيه');
  if (typeof b.payment_method !== 'string' || !(PLATFORM_PAYMENT_METHODS as readonly string[]).includes(b.payment_method)) return fail('payment_method', 'اختر طريقة الدفع');
  const paid = readDateOnly(b.paid_on);
  if (!paid || Date.parse(paid) > now) return fail('paid_on', 'اختر تاريخًا لا يتجاوز اليوم');
  const reference = typeof b.reference === 'string' && b.reference.trim() ? b.reference.trim().slice(0, 80) : null;
  const rawNote = typeof b.note === 'string' ? normalizeReason(b.note) : '';
  if (b.kind === 'failure' && rawNote.length < REASON_MIN) return fail('note', 'اكتب سبب الإخفاق');
  if (rawNote.length > REASON_MAX) return fail('note', 'الملاحظة أطول من المسموح');
  return {
    ok: true,
    value: { kind: b.kind, amount_piasters: b.amount_piasters as number, payment_method: b.payment_method, paid_at: paid, reference, note: rawNote || null, extend: b.kind === 'payment' && b.extend !== false },
  };
}
