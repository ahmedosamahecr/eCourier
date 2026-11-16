import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  EMPTY_EXTRAS,
  calculatePayslip,
  isCalendarDate,
  previewTerms,
  weekDatesLabel,
  weekLabel,
  weekRange,
  weekStartOf,
  type PayTerms,
  type WeeklyExtras,
} from '../engine.ts';

/** The reference case of the plan: daily 100, day 50, night 70 EGP, week of Sun 2026-10-04. */
const TERMS: PayTerms = {
  daily_piasters: 10_000,
  day_order_piasters: 5_000,
  night_enabled: true,
  night_order_piasters: 7_000,
  day_window_start: '08:00',
  day_window_end: '20:00',
};

const WEEK = '2026-10-04';

// Orders per day (total of the day, night orders among them): Sun 0, Mon 15 (3), Tue 11 (2),
// Wed 0, Thu 14 (5), Fri 16 (6), Sat 11 (4) → 67 orders, 20 night, 47 day, 5 worked days.
const DAYS = [
  { date: '2026-10-04', day_orders: 0, night_orders: 0 },
  { date: '2026-10-05', day_orders: 12, night_orders: 3 },
  { date: '2026-10-06', day_orders: 9, night_orders: 2 },
  { date: '2026-10-07', day_orders: 0, night_orders: 0 },
  { date: '2026-10-08', day_orders: 9, night_orders: 5 },
  { date: '2026-10-09', day_orders: 10, night_orders: 6 },
  { date: '2026-10-10', day_orders: 7, night_orders: 4 },
];

const EXTRAS: WeeklyExtras = {
  ...EMPTY_EXTRAS,
  tips_piasters: 1_000,
  distance_piasters: 13_800,
  client_bonus_piasters: 20_000,
  company_bonus_piasters: 10_000,
};

const INSURANCE = { service_id: 'svc-1', label: 'تأمين صحي', fee_piasters: 5_000 };

describe('calculatePayslip', () => {
  it('matches the reference case: net 4,648 EGP', () => {
    const result = calculatePayslip({ terms: TERMS, week_start: WEEK, days: DAYS, extras: EXTRAS, service_fees: [INSURANCE] });

    assert.equal(result.worked_days, 5);
    assert.equal(result.total_orders, 67);
    assert.equal(result.total_day_orders, 47);
    assert.equal(result.total_night_orders, 20);

    const amount = (code: string) => result.lines.find((line) => line.code === code)?.amount_piasters;
    assert.equal(amount('DAILY'), 50_000); // 5 × 100
    assert.equal(amount('DAY_ORDERS'), 235_000); // 47 × 50
    assert.equal(amount('NIGHT_ORDERS'), 140_000); // 20 × 70
    assert.equal(amount('DISTANCE'), 13_800);
    assert.equal(amount('TIPS'), 1_000);
    assert.equal(amount('CLIENT_BONUS'), 20_000);
    assert.equal(amount('COMPANY_BONUS'), 10_000);
    assert.equal(amount('SERVICE_FEE'), 5_000);

    assert.equal(result.gross_piasters, 469_800);
    assert.equal(result.deductions_piasters, 5_000);
    assert.equal(result.net_piasters, 464_800);
    assert.deepEqual(result.exceptions, []);
  });

  it('is deterministic and lists all 7 days, Sunday first', () => {
    const a = calculatePayslip({ terms: TERMS, week_start: WEEK, days: DAYS, extras: EXTRAS, service_fees: [INSURANCE] });
    const b = calculatePayslip({ terms: TERMS, week_start: WEEK, days: [...DAYS].reverse(), extras: EXTRAS, service_fees: [INSURANCE] });
    assert.deepEqual(a, b);
    assert.deepEqual(
      a.days.map((day) => day.date),
      ['2026-10-04', '2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08', '2026-10-09', '2026-10-10']
    );
    assert.equal(a.days[0].worked, false);
    assert.equal(a.days[1].total_piasters, 10_000 + 12 * 5_000 + 3 * 7_000);
  });

  it('pays the daily amount only for days with orders', () => {
    const result = calculatePayslip({
      terms: TERMS,
      week_start: WEEK,
      days: [{ date: '2026-10-05', day_orders: 1, night_orders: 0 }],
      extras: EMPTY_EXTRAS,
      service_fees: [],
    });
    assert.equal(result.worked_days, 1);
    assert.equal(result.lines.find((line) => line.code === 'DAILY')?.amount_piasters, 10_000);
    assert.equal(result.net_piasters, 15_000);
  });

  it('commission only: no daily line', () => {
    const result = calculatePayslip({
      terms: { ...TERMS, daily_piasters: 0 },
      week_start: WEEK,
      days: DAYS,
      extras: EMPTY_EXTRAS,
      service_fees: [],
    });
    assert.equal(result.lines.some((line) => line.code === 'DAILY'), false);
    assert.equal(result.net_piasters, 235_000 + 140_000);
  });

  it('night disabled: night orders pay the day rate under one commission line', () => {
    const result = calculatePayslip({
      terms: { ...TERMS, night_enabled: false },
      week_start: WEEK,
      days: DAYS,
      extras: EMPTY_EXTRAS,
      service_fees: [],
    });
    const night = result.lines.find((line) => line.code === 'NIGHT_ORDERS');
    assert.equal(night?.unit_piasters, 5_000);
    assert.equal(result.lines.find((line) => line.code === 'DAY_ORDERS')?.label, 'عمولة الطلبات');
    assert.equal(result.net_piasters, 50_000 + 67 * 5_000);
  });

  it('flags a week without orders', () => {
    const result = calculatePayslip({ terms: TERMS, week_start: WEEK, days: [], extras: EMPTY_EXTRAS, service_fees: [] });
    assert.equal(result.net_piasters, 0);
    assert.deepEqual(result.exceptions, ['NO_WORKED_DAYS']);
  });

  it('flags missing terms and a negative net', () => {
    const result = calculatePayslip({
      terms: null,
      week_start: WEEK,
      days: DAYS,
      extras: { ...EMPTY_EXTRAS, deductions: [{ label: 'جزاء', amount_piasters: 5_000, reason: 'تأخير' }] },
      service_fees: [],
    });
    assert.equal(result.net_piasters, -5_000);
    assert.deepEqual(result.exceptions, ['MISSING_TERMS', 'NEGATIVE_NET']);
    assert.equal(result.lines[0].note, 'تأخير');
  });

  it('rejects days outside the week, duplicates and a week start that is not a Sunday', () => {
    const base = { terms: TERMS, extras: EMPTY_EXTRAS, service_fees: [] };
    assert.throws(() => calculatePayslip({ ...base, week_start: WEEK, days: [{ date: '2026-10-11', day_orders: 1, night_orders: 0 }] }), RangeError);
    assert.throws(
      () =>
        calculatePayslip({
          ...base,
          week_start: WEEK,
          days: [
            { date: '2026-10-05', day_orders: 1, night_orders: 0 },
            { date: '2026-10-05', day_orders: 2, night_orders: 0 },
          ],
        }),
      RangeError
    );
    assert.throws(() => calculatePayslip({ ...base, week_start: '2026-10-05', days: [] }), RangeError);
    assert.throws(() => calculatePayslip({ ...base, week_start: WEEK, days: [{ date: '2026-10-05', day_orders: -1, night_orders: 0 }] }), RangeError);
    assert.throws(() => calculatePayslip({ ...base, week_start: WEEK, days: [{ date: '2026-10-05', day_orders: 1.5, night_orders: 0 }] }), RangeError);
  });

  it('skips zero-amount fees and deductions', () => {
    const result = calculatePayslip({
      terms: TERMS,
      week_start: WEEK,
      days: DAYS,
      extras: { ...EMPTY_EXTRAS, deductions: [{ label: 'x', amount_piasters: 0, reason: '' }] },
      service_fees: [{ ...INSURANCE, fee_piasters: 0 }],
    });
    assert.equal(result.lines.filter((line) => line.kind === 'deduction').length, 0);
  });
});

describe('previewTerms', () => {
  it('matches a payslip with the same orders', () => {
    const preview = previewTerms(TERMS, { worked_days: 6, day_orders: 60, night_orders: 20 });
    assert.equal(preview.worked_days, 6);
    assert.equal(preview.net_piasters, 6 * 10_000 + 60 * 5_000 + 20 * 7_000);
  });

  it('counts worked days even when orders are fewer than days', () => {
    const preview = previewTerms(TERMS, { worked_days: 6, day_orders: 3, night_orders: 0 });
    assert.equal(preview.worked_days, 3);
  });
});

describe('weeks', () => {
  it('starts on Sunday and labels by ISO week', () => {
    assert.equal(weekStartOf('2026-10-07'), '2026-10-04');
    assert.equal(weekStartOf('2026-10-04'), '2026-10-04');
    assert.equal(weekStartOf('2026-10-10'), '2026-10-04');
    const range = weekRange('2026-10-07');
    assert.equal(range.start, '2026-10-04');
    assert.equal(range.end, '2026-10-10');
    assert.equal(range.week_number, 41);
    assert.equal(weekLabel('2026-10-04'), 'الأسبوع 41');
    assert.equal(weekDatesLabel('2026-10-04'), '4–10 أكتوبر 2026');
    assert.equal(weekDatesLabel('2026-09-27'), '27 سبتمبر – 3 أكتوبر 2026');
    assert.equal(weekDatesLabel('2026-12-27'), '27 ديسمبر 2026 – 2 يناير 2027');
    // Plain text with no bidirectional control characters, so a note can store it as it is.
    assert.ok(!/[\u200e\u200f\u2066-\u2069]/.test(weekDatesLabel('2026-10-04')));
  });

  it('knows real calendar dates', () => {
    assert.equal(isCalendarDate('2026-02-28'), true);
    assert.equal(isCalendarDate('2026-02-30'), false);
    assert.equal(isCalendarDate('2026-2-3'), false);
    assert.equal(isCalendarDate('2024-02-29'), true, 'leap year');
    assert.equal(isCalendarDate('2023-02-29'), false);
    // Date.UTC maps a two-digit year to 1900+, so a year under 100 must not pass as 19xx.
    assert.equal(isCalendarDate('0050-01-01'), true);
    assert.equal(isCalendarDate('0050-02-30'), false);
  });
});
