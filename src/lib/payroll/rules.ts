// Relative imports with extensions, so `node --test` can run this module without a bundler.
import { parseEgpToPiasters } from '../money.ts';
import {
  DEFAULT_PAY_TERMS,
  EMPTY_EXTRAS,
  isCalendarDate,
  isClockTime,
  weekRange,
  type DayInput,
  type ManualDeduction,
  type PayTerms,
  type WeeklyExtras,
} from './engine.ts';

export type PayoutMethod = 'vodafone_cash' | 'instapay' | 'cash' | 'bank';

/**
 * Validation of what the team types for projects, branches, services and weekly payslips,
 * shared by the forms (instant feedback) and the API routes (the real check). Messages are
 * user-facing Arabic. Each `read*` function takes an unknown JSON body and returns either the
 * typed value or the first field error.
 */

/** One amount of pay terms or one weekly amount: at most 100,000 EGP. */
export const MAX_AMOUNT_PIASTERS = 10_000_000;
/** Orders in one day: a sanity cap, not a business rule. */
export const MAX_ORDERS_PER_DAY = 500;
export const MAX_DEDUCTIONS = 10;

export type FieldError = { field: string; message: string };
export type Read<T> = { ok: true; value: T } | { ok: false; error: FieldError };

const fail = (field: string, message: string): Read<never> => ({ ok: false, error: { field, message } });

export const PAYOUT_METHODS: PayoutMethod[] = ['vodafone_cash', 'instapay', 'cash', 'bank'];

export const PAYOUT_METHOD_META: Record<PayoutMethod, { label: string; accountLabel: string | null; accountHint: string | null }> = {
  vodafone_cash: { label: 'فودافون كاش', accountLabel: 'رقم المحفظة', accountHint: 'رقم الموبايل المرتبط بالمحفظة' },
  instapay: { label: 'إنستاباي', accountLabel: 'عنوان إنستاباي أو رقم الموبايل', accountHint: 'مثل name@instapay' },
  cash: { label: 'كاش', accountLabel: null, accountHint: null },
  bank: { label: 'تحويل بنكي', accountLabel: 'رقم الحساب أو IBAN', accountHint: null },
};

export function isPayoutMethod(value: unknown): value is PayoutMethod {
  return typeof value === 'string' && (PAYOUT_METHODS as string[]).includes(value);
}

/** Masks a wallet or account number to its last 4 characters. */
export function maskAccount(account: string | null | undefined): string {
  if (!account) return '—';
  const clean = account.trim();
  if (clean.length <= 4) return clean;
  return `••••${clean.slice(-4)}`;
}

// ---------------------------------------------------------------------------
// Primitive readers
// ---------------------------------------------------------------------------

function readText(value: unknown, field: string, label: string, min: number, max: number): Read<string> {
  if (typeof value !== 'string') return fail(field, `${label} مطلوب`);
  const clean = value.trim().replace(/\s+/g, ' ');
  if (clean.length < min) return fail(field, min <= 1 ? `${label} مطلوب` : `${label} يجب ألا يقل عن ${min} أحرف`);
  if (clean.length > max) return fail(field, `${label} أطول من المسموح`);
  return { ok: true, value: clean };
}

function readOptionalText(value: unknown, field: string, label: string, max: number): Read<string> {
  if (value === undefined || value === null) return { ok: true, value: '' };
  if (typeof value !== 'string') return fail(field, `${label} غير صالح`);
  const clean = value.trim().replace(/\s+/g, ' ');
  if (clean.length > max) return fail(field, `${label} أطول من المسموح`);
  return { ok: true, value: clean };
}

/** Accepts integer piasters (number) or typed pounds (string). Empty = 0 when `allowEmpty`. */
export function readAmount(value: unknown, field: string, label: string, allowEmpty = true): Read<number> {
  if (value === undefined || value === null || value === '') {
    return allowEmpty ? { ok: true, value: 0 } : fail(field, `${label} مطلوب`);
  }
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value < 0) return fail(field, `${label} يجب أن يكون مبلغًا صحيحًا`);
    if (value > MAX_AMOUNT_PIASTERS) return fail(field, `${label} أكبر من المسموح`);
    return { ok: true, value };
  }
  if (typeof value === 'string') {
    const piasters = parseEgpToPiasters(value, MAX_AMOUNT_PIASTERS);
    if (piasters === null) return fail(field, `${label}: اكتب مبلغًا صحيحًا بالجنيه`);
    return { ok: true, value: piasters };
  }
  return fail(field, `${label} غير صالح`);
}

function readCount(value: unknown, field: string, label: string, max: number): Read<number> {
  if (value === undefined || value === null || value === '') return { ok: true, value: 0 };
  const number = typeof value === 'string' ? Number(value.trim()) : value;
  if (typeof number !== 'number' || !Number.isSafeInteger(number) || number < 0) return fail(field, `${label} يجب أن يكون عددًا صحيحًا`);
  if (number > max) return fail(field, `${label} أكبر من المسموح (${max})`);
  return { ok: true, value: number };
}

function readBoolean(value: unknown, field: string, fallback: boolean): Read<boolean> {
  if (value === undefined || value === null) return { ok: true, value: fallback };
  if (typeof value !== 'boolean') return fail(field, 'قيمة غير صالحة');
  return { ok: true, value };
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

// ---------------------------------------------------------------------------
// Pay terms
// ---------------------------------------------------------------------------

export function readPayTerms(input: unknown, prefix = 'terms'): Read<PayTerms> {
  if (!isRecord(input)) return fail(prefix, 'شروط المحاسبة مطلوبة');
  const daily = readAmount(input.daily_piasters, `${prefix}.daily_piasters`, 'الأجر اليومي');
  if (!daily.ok) return daily;
  const day = readAmount(input.day_order_piasters, `${prefix}.day_order_piasters`, 'عمولة الطلب النهاري');
  if (!day.ok) return day;
  const nightEnabled = readBoolean(input.night_enabled, `${prefix}.night_enabled`, false);
  if (!nightEnabled.ok) return nightEnabled;
  const night = readAmount(input.night_order_piasters, `${prefix}.night_order_piasters`, 'عمولة الطلب الليلي');
  if (!night.ok) return night;
  const start = typeof input.day_window_start === 'string' && input.day_window_start ? input.day_window_start : DEFAULT_PAY_TERMS.day_window_start;
  const end = typeof input.day_window_end === 'string' && input.day_window_end ? input.day_window_end : DEFAULT_PAY_TERMS.day_window_end;
  if (!isClockTime(start)) return fail(`${prefix}.day_window_start`, 'بداية الفترة النهارية بصيغة ساعة:دقيقة');
  if (!isClockTime(end)) return fail(`${prefix}.day_window_end`, 'نهاية الفترة النهارية بصيغة ساعة:دقيقة');
  if (start === end) return fail(`${prefix}.day_window_end`, 'بداية الفترة النهارية ونهايتها متساويتان');
  if (daily.value === 0 && day.value === 0 && (!nightEnabled.value || night.value === 0)) {
    return fail(`${prefix}.day_order_piasters`, 'اكتب أجرًا يوميًا أو عمولة للطلب على الأقل');
  }
  if (nightEnabled.value && night.value === 0) return fail(`${prefix}.night_order_piasters`, 'اكتب عمولة الطلب الليلي أو أوقف الفترة الليلية');
  return {
    ok: true,
    value: {
      daily_piasters: daily.value,
      day_order_piasters: day.value,
      night_enabled: nightEnabled.value,
      night_order_piasters: nightEnabled.value ? night.value : 0,
      day_window_start: start,
      day_window_end: end,
    },
  };
}

// ---------------------------------------------------------------------------
// Projects, branches, services
// ---------------------------------------------------------------------------

export interface ProjectInput {
  name: string;
  client_name: string;
  default_terms: PayTerms;
}

export function readProjectInput(body: unknown): Read<ProjectInput> {
  if (!isRecord(body)) return fail('name', 'طلب غير صالح');
  const name = readText(body.name, 'name', 'اسم المشروع', 2, 60);
  if (!name.ok) return name;
  const client = readOptionalText(body.client_name, 'client_name', 'اسم العميل', 60);
  if (!client.ok) return client;
  const terms = readPayTerms(body.default_terms, 'default_terms');
  if (!terms.ok) return terms;
  return { ok: true, value: { name: name.value, client_name: client.value || name.value, default_terms: terms.value } };
}

export interface BranchInput {
  name: string;
  zone_id: string | null;
  terms_override: PayTerms | null;
}

export function readBranchInput(body: unknown): Read<BranchInput> {
  if (!isRecord(body)) return fail('name', 'طلب غير صالح');
  const name = readText(body.name, 'name', 'اسم الفرع', 2, 60);
  if (!name.ok) return name;
  const zone = body.zone_id === undefined || body.zone_id === null || body.zone_id === '' ? null : body.zone_id;
  if (zone !== null && typeof zone !== 'string') return fail('zone_id', 'المنطقة غير صالحة');
  let override: PayTerms | null = null;
  if (body.terms_override !== undefined && body.terms_override !== null) {
    const terms = readPayTerms(body.terms_override, 'terms_override');
    if (!terms.ok) return terms;
    override = terms.value;
  }
  return { ok: true, value: { name: name.value, zone_id: zone, terms_override: override } };
}

export interface ServiceInput {
  name: string;
  description: string;
  weekly_fee_piasters: number;
}

export function readServiceInput(body: unknown): Read<ServiceInput> {
  if (!isRecord(body)) return fail('name', 'طلب غير صالح');
  const name = readText(body.name, 'name', 'اسم الخدمة', 2, 60);
  if (!name.ok) return name;
  const description = readOptionalText(body.description, 'description', 'الوصف', 200);
  if (!description.ok) return description;
  const fee = readAmount(body.weekly_fee_piasters, 'weekly_fee_piasters', 'الاشتراك الأسبوعي', false);
  if (!fee.ok) return fee;
  if (fee.value === 0) return fail('weekly_fee_piasters', 'الاشتراك الأسبوعي يجب أن يكون أكبر من صفر');
  return { ok: true, value: { name: name.value, description: description.value, weekly_fee_piasters: fee.value } };
}

// ---------------------------------------------------------------------------
// Weekly payslip input (the same shape a spreadsheet import will produce)
// ---------------------------------------------------------------------------

export interface PayslipWeekInput {
  applicant_id: string;
  week_start: string;
  days: DayInput[];
  extras: WeeklyExtras;
}

export function readWeekStart(value: unknown, field = 'week_start'): Read<string> {
  if (typeof value !== 'string' || !isCalendarDate(value)) return fail(field, 'تاريخ الأسبوع غير صالح');
  if (weekRange(value).start !== value) return fail(field, 'الأسبوع يبدأ يوم الأحد');
  return { ok: true, value };
}

export function readPayslipWeekInput(body: unknown): Read<PayslipWeekInput> {
  if (!isRecord(body)) return fail('applicant_id', 'طلب غير صالح');
  if (typeof body.applicant_id !== 'string' || !body.applicant_id) return fail('applicant_id', 'المندوب مطلوب');
  const week = readWeekStart(body.week_start);
  if (!week.ok) return week;
  const range = weekRange(week.value);

  const days: DayInput[] = [];
  const rawDays = Array.isArray(body.days) ? body.days : [];
  const seen = new Set<string>();
  for (let index = 0; index < rawDays.length; index += 1) {
    const raw = rawDays[index];
    const field = `days.${index}`;
    if (!isRecord(raw) || typeof raw.date !== 'string' || !isCalendarDate(raw.date)) return fail(field, 'تاريخ اليوم غير صالح');
    if (raw.date < range.start || raw.date > range.end) return fail(field, 'اليوم خارج هذا الأسبوع');
    if (seen.has(raw.date)) return fail(field, 'اليوم مكرر');
    seen.add(raw.date);
    const day = readCount(raw.day_orders, `${field}.day_orders`, 'الطلبات النهارية', MAX_ORDERS_PER_DAY);
    if (!day.ok) return day;
    const night = readCount(raw.night_orders, `${field}.night_orders`, 'الطلبات الليلية', MAX_ORDERS_PER_DAY);
    if (!night.ok) return night;
    days.push({ date: raw.date, day_orders: day.value, night_orders: night.value });
  }

  const rawExtras = isRecord(body.extras) ? body.extras : {};
  const tips = readAmount(rawExtras.tips_piasters, 'extras.tips_piasters', 'الإكراميات');
  if (!tips.ok) return tips;
  const distance = readAmount(rawExtras.distance_piasters, 'extras.distance_piasters', 'بدل المسافات');
  if (!distance.ok) return distance;
  const clientBonus = readAmount(rawExtras.client_bonus_piasters, 'extras.client_bonus_piasters', 'بونص العميل');
  if (!clientBonus.ok) return clientBonus;
  const companyBonus = readAmount(rawExtras.company_bonus_piasters, 'extras.company_bonus_piasters', 'بونص الشركة');
  if (!companyBonus.ok) return companyBonus;
  const other = readAmount(rawExtras.other_earning_piasters, 'extras.other_earning_piasters', 'الإضافة الأخرى');
  if (!other.ok) return other;
  const otherNote = readOptionalText(rawExtras.other_earning_note, 'extras.other_earning_note', 'وصف الإضافة', 120);
  if (!otherNote.ok) return otherNote;
  if (other.value > 0 && !otherNote.value) return fail('extras.other_earning_note', 'اكتب وصف الإضافة الأخرى');

  const deductions: ManualDeduction[] = [];
  const rawDeductions = Array.isArray(rawExtras.deductions) ? rawExtras.deductions : [];
  if (rawDeductions.length > MAX_DEDUCTIONS) return fail('extras.deductions', `الخصومات ${MAX_DEDUCTIONS} على الأكثر`);
  for (let index = 0; index < rawDeductions.length; index += 1) {
    const raw = rawDeductions[index];
    const field = `extras.deductions.${index}`;
    if (!isRecord(raw)) return fail(field, 'خصم غير صالح');
    const label = readText(raw.label, `${field}.label`, 'عنوان الخصم', 2, 60);
    if (!label.ok) return label;
    const amount = readAmount(raw.amount_piasters, `${field}.amount_piasters`, 'مبلغ الخصم', false);
    if (!amount.ok) return amount;
    if (amount.value === 0) return fail(`${field}.amount_piasters`, 'مبلغ الخصم يجب أن يكون أكبر من صفر');
    const reason = readText(raw.reason, `${field}.reason`, 'سبب الخصم', 2, 200);
    if (!reason.ok) return reason;
    deductions.push({ label: label.value, amount_piasters: amount.value, reason: reason.value });
  }

  return {
    ok: true,
    value: {
      applicant_id: body.applicant_id,
      week_start: week.value,
      days,
      extras: {
        ...EMPTY_EXTRAS,
        tips_piasters: tips.value,
        distance_piasters: distance.value,
        client_bonus_piasters: clientBonus.value,
        company_bonus_piasters: companyBonus.value,
        other_earning_piasters: other.value,
        other_earning_note: otherNote.value,
        deductions,
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Payout details
// ---------------------------------------------------------------------------

export interface PayoutInput {
  payout_method: PayoutMethod | null;
  payout_account: string | null;
}

export function readPayoutInput(body: unknown): Read<PayoutInput> {
  if (!isRecord(body)) return fail('payout_method', 'طلب غير صالح');
  if (body.payout_method === null || body.payout_method === '') return { ok: true, value: { payout_method: null, payout_account: null } };
  if (!isPayoutMethod(body.payout_method)) return fail('payout_method', 'اختر طريقة القبض');
  const meta = PAYOUT_METHOD_META[body.payout_method];
  const account = readOptionalText(body.payout_account, 'payout_account', meta.accountLabel ?? 'رقم الحساب', 60);
  if (!account.ok) return account;
  if (meta.accountLabel && !account.value) return fail('payout_account', `اكتب ${meta.accountLabel}`);
  return { ok: true, value: { payout_method: body.payout_method, payout_account: meta.accountLabel ? account.value : null } };
}
