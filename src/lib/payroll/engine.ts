/**
 * The weekly payroll engine: one courier, one week, in and out, with no database and no clock.
 * Adapted from Couriers System `src/payroll-engine` (calculate.ts, periods.ts) to this product's
 * pay model: a daily amount for every day with orders, a per-order commission with a day rate and
 * a night rate, weekly amounts typed by the team, and deductions.
 *
 * Every amount is an integer number of piasters (100 piasters = 1 EGP). The engine only adds and
 * multiplies integers, so nothing is ever rounded. The same input always gives the same output,
 * so recalculating a payslip is idempotent. Dates are "YYYY-MM-DD" with no time zone.
 *
 * This module has no imports on purpose: it must stay importable from a Node test runner and
 * from the browser (live previews) alike.
 */

// ---------------------------------------------------------------------------
// Pay terms
// ---------------------------------------------------------------------------

/** What a branch (or a project, as the default for its branches) pays a courier. */
export interface PayTerms {
  /** Paid for every day that has at least one order; 0 = commission only. */
  daily_piasters: number;
  /** Commission per order delivered inside the day window. */
  day_order_piasters: number;
  /** Whether orders outside the day window pay a different commission. */
  night_enabled: boolean;
  /** Commission per order outside the day window (ignored when night_enabled is false). */
  night_order_piasters: number;
  /** "HH:MM", inclusive start of the day window, e.g. "08:00". */
  day_window_start: string;
  /** "HH:MM", exclusive end of the day window, e.g. "20:00". */
  day_window_end: string;
}

export const DEFAULT_PAY_TERMS: PayTerms = {
  daily_piasters: 0,
  day_order_piasters: 0,
  night_enabled: false,
  night_order_piasters: 0,
  day_window_start: '08:00',
  day_window_end: '20:00',
};

// ---------------------------------------------------------------------------
// Week inputs (the same columns a future spreadsheet import will carry)
// ---------------------------------------------------------------------------

export interface DayInput {
  /** "YYYY-MM-DD", inside the payslip's week. */
  date: string;
  /** Orders delivered inside the day window. */
  day_orders: number;
  /** Orders delivered outside the day window. */
  night_orders: number;
}

export interface ManualDeduction {
  label: string;
  amount_piasters: number;
  reason: string;
}

/** Amounts the team types once per week (not per day). */
export interface WeeklyExtras {
  tips_piasters: number;
  distance_piasters: number;
  /** Bonus paid by the client project (e.g. Amazon's commitment bonus). */
  client_bonus_piasters: number;
  /** Bonus paid by the delivery company itself. */
  company_bonus_piasters: number;
  other_earning_piasters: number;
  other_earning_note: string;
  deductions: ManualDeduction[];
}

export const EMPTY_EXTRAS: WeeklyExtras = {
  tips_piasters: 0,
  distance_piasters: 0,
  client_bonus_piasters: 0,
  company_bonus_piasters: 0,
  other_earning_piasters: 0,
  other_earning_note: '',
  deductions: [],
};

/** The weekly fee of an optional service the courier is subscribed to for this week. */
export interface ServiceFee {
  service_id: string;
  label: string;
  fee_piasters: number;
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

export type LineKind = 'earning' | 'deduction';

export type LineCode =
  | 'DAILY'
  | 'DAY_ORDERS'
  | 'NIGHT_ORDERS'
  | 'DISTANCE'
  | 'TIPS'
  | 'CLIENT_BONUS'
  | 'COMPANY_BONUS'
  | 'OTHER_EARNING'
  | 'SERVICE_FEE'
  | 'DEDUCTION';

export interface PayslipLine {
  kind: LineKind;
  code: LineCode;
  label: string;
  /** Orders or days when the amount is quantity × unit; null for flat amounts. */
  quantity: number | null;
  unit_piasters: number | null;
  amount_piasters: number;
  /** The reason of a deduction, the note of "other earning", the service of a fee. */
  note: string | null;
  /** The service or deduction this line comes from. */
  ref_id: string | null;
}

export interface PayslipDay {
  date: string;
  /** The day had at least one order, so the daily amount is paid. */
  worked: boolean;
  day_orders: number;
  night_orders: number;
  daily_piasters: number;
  day_orders_piasters: number;
  night_orders_piasters: number;
  total_piasters: number;
}

export type PayslipException = 'MISSING_TERMS' | 'NO_WORKED_DAYS' | 'NEGATIVE_NET';

export interface PayslipResult {
  days: PayslipDay[];
  lines: PayslipLine[];
  gross_piasters: number;
  deductions_piasters: number;
  net_piasters: number;
  worked_days: number;
  total_orders: number;
  total_day_orders: number;
  total_night_orders: number;
  exceptions: PayslipException[];
}

export const LINE_LABELS: Record<Exclude<LineCode, 'SERVICE_FEE' | 'DEDUCTION'>, string> = {
  DAILY: 'الأجر اليومي',
  DAY_ORDERS: 'عمولة الطلبات النهارية',
  NIGHT_ORDERS: 'عمولة الطلبات الليلية',
  DISTANCE: 'بدل مسافات',
  TIPS: 'إكراميات',
  CLIENT_BONUS: 'بونص العميل',
  COMPANY_BONUS: 'بونص الشركة',
  OTHER_EARNING: 'إضافة أخرى',
};

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

function assertCount(value: number, what: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${what} must be a whole number of at least 0, got ${value}`);
  }
}

/** a × b for whole numbers, refusing a result beyond the safe integer range. */
function times(a: number, b: number, what: string): number {
  const product = a * b;
  if (!Number.isSafeInteger(product)) throw new RangeError(`${what} is too large`);
  return product;
}

/** The sum of whole amounts, refusing a total beyond the safe integer range. */
function sum(values: readonly number[], what: string): number {
  const total = values.reduce((carry, value) => carry + value, 0);
  if (!Number.isSafeInteger(total)) throw new RangeError(`${what} is too large`);
  return total;
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isClockTime(value: string): boolean {
  return TIME.test(value);
}

export function assertPayTerms(terms: PayTerms): void {
  assertCount(terms.daily_piasters, 'daily_piasters');
  assertCount(terms.day_order_piasters, 'day_order_piasters');
  assertCount(terms.night_order_piasters, 'night_order_piasters');
  if (!isClockTime(terms.day_window_start)) throw new RangeError(`day_window_start is not HH:MM: ${terms.day_window_start}`);
  if (!isClockTime(terms.day_window_end)) throw new RangeError(`day_window_end is not HH:MM: ${terms.day_window_end}`);
}

/** Terms that cannot pay anything: no daily amount and no commission. */
export function termsPayNothing(terms: PayTerms): boolean {
  const night = terms.night_enabled ? terms.night_order_piasters : 0;
  return terms.daily_piasters === 0 && terms.day_order_piasters === 0 && night === 0;
}

// ---------------------------------------------------------------------------
// Weeks (Sunday to Saturday), as calendar dates with no time zone
// ---------------------------------------------------------------------------

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar date written "YYYY-MM-DD" (2026-02-30 is not one). */
export function isCalendarDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  // Date.UTC maps years 0-99 to 1900+, so set the year explicitly before comparing it back.
  const date = new Date(Date.UTC(2000, month - 1, day));
  date.setUTCFullYear(year);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function toUtc(isoDate: string): Date {
  if (!isCalendarDate(isoDate)) throw new RangeError(`not a calendar date (YYYY-MM-DD): ${isoDate}`);
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

const toIso = (date: Date) => date.toISOString().slice(0, 10);

export function addDays(isoDate: string, days: number): string {
  if (!Number.isSafeInteger(days)) throw new RangeError(`days must be a whole number, got ${days}`);
  const date = toUtc(isoDate);
  date.setUTCDate(date.getUTCDate() + days);
  return toIso(date);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(isoDate: string): number {
  return toUtc(isoDate).getUTCDay();
}

/** The Sunday that starts the week containing `isoDate`. */
export function weekStartOf(isoDate: string): string {
  return addDays(isoDate, -weekdayOf(isoDate));
}

/** ISO 8601 week number and week-year of a date. */
export function isoWeek(isoDate: string): { week: number; year: number } {
  const date = toUtc(isoDate);
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - weekday);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return { week, year: date.getUTCFullYear() };
}

export interface WeekRange {
  /** Sunday. */
  start: string;
  /** Saturday. */
  end: string;
  /** The 7 dates, Sunday first. */
  dates: string[];
  /** ISO week of the week's middle day, e.g. 41. */
  week_number: number;
  week_year: number;
}

/** The Sunday-to-Saturday week containing `isoDate`. */
export function weekRange(isoDate: string): WeekRange {
  const start = weekStartOf(isoDate);
  const dates = Array.from({ length: 7 }, (_, index) => addDays(start, index));
  const { week, year } = isoWeek(addDays(start, 3));
  return { start, end: dates[6], dates, week_number: week, week_year: year };
}

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

/** The Arabic name of month 1-12. */
function monthName(month: number): string {
  return ARABIC_MONTHS[month - 1] ?? String(month);
}

/**
 * "4–10 أكتوبر 2026" or "28 سبتمبر – 4 أكتوبر 2026" for the week starting on `weekStart`.
 * Plain text, so it can also be stored in a note. Rendered inside Arabic (right-to-left) text it
 * must be isolated, or the two numbers swap places visually: use <bdi> around it in components.
 */
export function weekDatesLabel(weekStart: string): string {
  const range = weekRange(weekStart);
  const [sy, sm, sd] = range.start.split('-').map(Number) as [number, number, number];
  const [ey, em, ed] = range.end.split('-').map(Number) as [number, number, number];
  if (sm === em) return `${sd}–${ed} ${monthName(sm)} ${ey}`;
  if (sy === ey) return `${sd} ${monthName(sm)} – ${ed} ${monthName(em)} ${ey}`;
  return `${sd} ${monthName(sm)} ${sy} – ${ed} ${monthName(em)} ${ey}`;
}

/** "الأسبوع 41" */
export function weekLabel(weekStart: string): string {
  return `الأسبوع ${weekRange(weekStart).week_number}`;
}

// ---------------------------------------------------------------------------
// The calculation
// ---------------------------------------------------------------------------

export interface PayslipInput {
  /** The branch's terms as copied into the payslip; null when the courier has none. */
  terms: PayTerms | null;
  /** Sunday. Every day must fall inside this week. */
  week_start: string;
  days: readonly DayInput[];
  extras: WeeklyExtras;
  /** Weekly fees of the courier's active optional services. */
  service_fees: readonly ServiceFee[];
}

function flatLine(code: Exclude<LineCode, 'SERVICE_FEE' | 'DEDUCTION'>, amount: number, note: string | null = null): PayslipLine {
  return { kind: 'earning', code, label: LINE_LABELS[code], quantity: null, unit_piasters: null, amount_piasters: amount, note, ref_id: null };
}

export function calculatePayslip(input: PayslipInput): PayslipResult {
  const { terms } = input;
  if (terms) assertPayTerms(terms);
  const daily = terms?.daily_piasters ?? 0;
  const dayRate = terms?.day_order_piasters ?? 0;
  const nightEnabled = terms?.night_enabled ?? false;
  // Without a night rate, night orders pay the day rate: the team may still record them.
  const nightRate = terms ? (nightEnabled ? terms.night_order_piasters : terms.day_order_piasters) : 0;

  const range = weekRange(input.week_start);
  if (range.start !== input.week_start) throw new RangeError(`week_start ${input.week_start} is not a Sunday`);

  const seen = new Set<string>();
  for (const day of input.days) {
    if (!isCalendarDate(day.date)) throw new RangeError(`not a calendar date (YYYY-MM-DD): ${day.date}`);
    if (day.date < range.start || day.date > range.end) throw new RangeError(`day ${day.date} is outside the week of ${range.start}`);
    if (seen.has(day.date)) throw new RangeError(`duplicate day ${day.date}`);
    seen.add(day.date);
  }

  // Every one of the 7 days appears in the output, so the courier sees the days without orders too.
  const byDate = new Map(input.days.map((day) => [day.date, day]));
  const days: PayslipDay[] = range.dates.map((date) => {
    const day = byDate.get(date) ?? { date, day_orders: 0, night_orders: 0 };
    assertCount(day.day_orders, `day orders on ${date}`);
    assertCount(day.night_orders, `night orders on ${date}`);
    const worked = day.day_orders + day.night_orders > 0;
    const dailyPiasters = worked ? daily : 0;
    const dayOrdersPiasters = times(day.day_orders, dayRate, `day orders on ${date}`);
    const nightOrdersPiasters = times(day.night_orders, nightRate, `night orders on ${date}`);
    return {
      date,
      worked,
      day_orders: day.day_orders,
      night_orders: day.night_orders,
      daily_piasters: dailyPiasters,
      day_orders_piasters: dayOrdersPiasters,
      night_orders_piasters: nightOrdersPiasters,
      total_piasters: dailyPiasters + dayOrdersPiasters + nightOrdersPiasters,
    };
  });

  const workedDays = days.filter((day) => day.worked).length;
  const totalDayOrders = days.reduce((sum, day) => sum + day.day_orders, 0);
  const totalNightOrders = days.reduce((sum, day) => sum + day.night_orders, 0);

  const lines: PayslipLine[] = [];
  if (terms && daily > 0) {
    lines.push({
      kind: 'earning',
      code: 'DAILY',
      label: LINE_LABELS.DAILY,
      quantity: workedDays,
      unit_piasters: daily,
      amount_piasters: times(workedDays, daily, 'daily pay'),
      note: null,
      ref_id: null,
    });
  }
  if (terms && totalDayOrders > 0) {
    lines.push({
      kind: 'earning',
      code: 'DAY_ORDERS',
      label: nightEnabled ? LINE_LABELS.DAY_ORDERS : 'عمولة الطلبات',
      quantity: totalDayOrders,
      unit_piasters: dayRate,
      amount_piasters: times(totalDayOrders, dayRate, 'day orders'),
      note: null,
      ref_id: null,
    });
  }
  if (terms && totalNightOrders > 0) {
    lines.push({
      kind: 'earning',
      code: 'NIGHT_ORDERS',
      label: LINE_LABELS.NIGHT_ORDERS,
      quantity: totalNightOrders,
      unit_piasters: nightRate,
      amount_piasters: times(totalNightOrders, nightRate, 'night orders'),
      note: null,
      ref_id: null,
    });
  }

  const extras = input.extras;
  assertCount(extras.distance_piasters, 'distance');
  assertCount(extras.tips_piasters, 'tips');
  assertCount(extras.client_bonus_piasters, 'client bonus');
  assertCount(extras.company_bonus_piasters, 'company bonus');
  assertCount(extras.other_earning_piasters, 'other earning');
  if (extras.distance_piasters > 0) lines.push(flatLine('DISTANCE', extras.distance_piasters));
  if (extras.tips_piasters > 0) lines.push(flatLine('TIPS', extras.tips_piasters));
  if (extras.client_bonus_piasters > 0) lines.push(flatLine('CLIENT_BONUS', extras.client_bonus_piasters));
  if (extras.company_bonus_piasters > 0) lines.push(flatLine('COMPANY_BONUS', extras.company_bonus_piasters));
  if (extras.other_earning_piasters > 0) {
    lines.push(flatLine('OTHER_EARNING', extras.other_earning_piasters, extras.other_earning_note.trim() || null));
  }

  for (const fee of input.service_fees) {
    assertCount(fee.fee_piasters, `fee of ${fee.service_id}`);
    if (fee.fee_piasters === 0) continue;
    lines.push({
      kind: 'deduction',
      code: 'SERVICE_FEE',
      label: `اشتراك ${fee.label}`,
      quantity: null,
      unit_piasters: null,
      amount_piasters: fee.fee_piasters,
      note: null,
      ref_id: fee.service_id,
    });
  }
  extras.deductions.forEach((deduction, index) => {
    assertCount(deduction.amount_piasters, `deduction ${index + 1}`);
    if (deduction.amount_piasters === 0) return;
    lines.push({
      kind: 'deduction',
      code: 'DEDUCTION',
      label: deduction.label.trim() || 'خصم',
      quantity: null,
      unit_piasters: null,
      amount_piasters: deduction.amount_piasters,
      note: deduction.reason.trim() || null,
      ref_id: null,
    });
  });

  const gross = sum(lines.filter((line) => line.kind === 'earning').map((line) => line.amount_piasters), 'gross pay');
  const deductions = sum(lines.filter((line) => line.kind === 'deduction').map((line) => line.amount_piasters), 'deductions');
  const net = gross - deductions;

  const exceptions: PayslipException[] = [];
  if (!terms || termsPayNothing(terms)) exceptions.push('MISSING_TERMS');
  if (workedDays === 0) exceptions.push('NO_WORKED_DAYS');
  if (net < 0) exceptions.push('NEGATIVE_NET');

  return {
    days,
    lines,
    gross_piasters: gross,
    deductions_piasters: deductions,
    net_piasters: net,
    worked_days: workedDays,
    total_orders: totalDayOrders + totalNightOrders,
    total_day_orders: totalDayOrders,
    total_night_orders: totalNightOrders,
    exceptions,
  };
}

/**
 * What the terms editor previews: the week total for a typical week, computed by the engine
 * itself so the preview and a real payslip can never disagree.
 */
export function previewTerms(terms: PayTerms, sample: { worked_days: number; day_orders: number; night_orders: number }): PayslipResult {
  assertCount(sample.worked_days, 'worked_days');
  assertCount(sample.day_orders, 'day_orders');
  assertCount(sample.night_orders, 'night_orders');
  if (sample.worked_days > 7) throw new RangeError('at most 7 worked days in a week');
  // Spread the orders over the worked days; where they fall does not change the total.
  const range = weekRange('2026-01-04');
  const workedDays = Math.max(sample.worked_days, sample.day_orders + sample.night_orders > 0 ? 1 : 0);
  const days: DayInput[] = [];
  for (let index = 0; index < workedDays; index += 1) {
    const share = (total: number) => Math.floor(total / workedDays) + (index < total % workedDays ? 1 : 0);
    const dayOrders = share(sample.day_orders);
    const nightOrders = share(sample.night_orders);
    // A worked day with no orders still needs one order to count; give it a day order from the pool when possible.
    days.push({ date: range.dates[index], day_orders: dayOrders, night_orders: nightOrders });
  }
  // Days the sample marks as worked but that received no order: lend them one so they count as worked.
  for (const day of days) {
    if (day.day_orders + day.night_orders === 0) {
      const donor = days.find((other) => other.day_orders > 1);
      if (donor) {
        donor.day_orders -= 1;
        day.day_orders += 1;
      }
    }
  }
  return calculatePayslip({ terms, week_start: range.start, days, extras: EMPTY_EXTRAS, service_fees: [] });
}
