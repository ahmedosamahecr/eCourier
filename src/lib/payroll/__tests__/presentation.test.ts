import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatPiasters } from '../../money.ts';
import { EMPTY_EXTRAS, type WeeklyExtras } from '../engine.ts';
import {
  SALARY_COPY,
  bonusAndTipsPiasters,
  classifyDayOrders,
  salaryDaysHeading,
  salarySummaryValues,
} from '../presentation.ts';

function days(orders: readonly number[]) {
  return orders.map((dayOrders, index) => ({
    date: `2026-10-${String(25 + index).padStart(2, '0')}`,
    day_orders: dayOrders,
    night_orders: 0,
  }));
}

describe('salary presentation', () => {
  it('sums only tips and the two existing bonus fields in integer piasters', () => {
    const extras: WeeklyExtras = {
      ...EMPTY_EXTRAS,
      tips_piasters: 1_000,
      client_bonus_piasters: 20_000,
      company_bonus_piasters: 10_000,
      distance_piasters: 91_000,
      other_earning_piasters: 73_000,
      deductions: [{ label: 'Test', amount_piasters: 57_000, reason: 'Excluded field' }],
    };
    assert.equal(bonusAndTipsPiasters(extras), 31_000);
    assert.equal(formatPiasters(bonusAndTipsPiasters(extras)), '310 ج.م');

    const changedExcludedFields = {
      ...extras,
      distance_piasters: 1,
      other_earning_piasters: 2,
      deductions: [],
    };
    assert.equal(bonusAndTipsPiasters(changedExcludedFields), 31_000);
  });

  it('fails closed for invalid bonus values and unsafe sums', () => {
    for (const value of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) {
      assert.throws(
        () => bonusAndTipsPiasters({ tips_piasters: value, client_bonus_piasters: 0, company_bonus_piasters: 0 }),
        RangeError
      );
    }
    assert.throws(
      () =>
        bonusAndTipsPiasters({
          tips_piasters: Number.MAX_SAFE_INTEGER,
          client_bonus_piasters: 1,
          company_bonus_piasters: 0,
        }),
      RangeError
    );
  });

  it('maps the same validated net to both requested net rows', () => {
    const extras = { tips_piasters: 1_000, client_bonus_piasters: 2_000, company_bonus_piasters: 3_000 };
    assert.deepEqual(salarySummaryValues(extras, { net_piasters: -5_000 }), {
      bonusAndTipsPiasters: 6_000,
      afterBonusPiasters: -5_000,
      finalNetPiasters: -5_000,
    });
    assert.equal(salarySummaryValues(extras, { net_piasters: 0 }).finalNetPiasters, 0);

    for (const net of [1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1, Number.MIN_SAFE_INTEGER - 1]) {
      assert.throws(() => salarySummaryValues(extras, { net_piasters: net }), RangeError);
    }
  });

  it('owns the exact Arabic labels, notes, and complete week heading', () => {
    assert.equal(SALARY_COPY.bonusAndTips, 'إجمالي البونص والإكراميات');
    assert.equal(SALARY_COPY.afterBonus, 'الراتب بعد إضافة البونص');
    assert.equal(SALARY_COPY.finalNet, 'صافي الإجمالي');
    assert.equal(
      SALARY_COPY.duplicateExplanation,
      'يعرض «الراتب بعد إضافة البونص» و«صافي الإجمالي» القيمة نفسها لأنها صافي التقفيلة النهائي بعد إضافة البونص والإكراميات وبعد تطبيق كل الخصومات المسجلة، ومنها السلف إذا سُجلت كخصم. عدد الطلبات الظاهر للتوضيح فقط؛ والقيمة المعتمدة هي بونص الشركة أو العميل.'
    );
    assert.equal(
      SALARY_COPY.dayAmountExplanation,
      'قيمة اليوم = الأجر اليومي المستحق إن وُجد + عدد الطلبات النهارية × سعرها + عدد الطلبات الليلية × سعرها، قبل البونص والإكراميات والخصومات.'
    );
    assert.equal(salaryDaysHeading('2026-10-25'), 'تفصيل الأيام 25–31 أكتوبر 2026');
    assert.equal(salaryDaysHeading('2026-09-27'), 'تفصيل الأيام 27 سبتمبر – 3 أكتوبر 2026');
    assert.equal(salaryDaysHeading('2026-12-27'), 'تفصيل الأيام 27 ديسمبر 2026 – 2 يناير 2027');
  });

  it('uses worked days only for the low-order threshold', () => {
    assert.deepEqual(
      classifyDayOrders(days([0, 2, 10, 0, 0, 0, 0])).map(({ orders, state }) => ({ orders, state })),
      [
        { orders: 0, state: 'zero' },
        { orders: 2, state: 'low' },
        { orders: 10, state: 'normal' },
        { orders: 0, state: 'zero' },
        { orders: 0, state: 'zero' },
        { orders: 0, state: 'zero' },
        { orders: 0, state: 'zero' },
      ]
    );
  });

  it('classifies representative zero, low, and normal days', () => {
    assert.deepEqual(
      classifyDayOrders(days([0, 1, 10, 12, 8, 0, 15])).map((day) => day.state),
      ['zero', 'low', 'normal', 'normal', 'normal', 'zero', 'normal']
    );
  });

  it('uses combined day and night orders and keeps the strict equality boundary normal', () => {
    const combined = classifyDayOrders([
      { date: 'a', day_orders: 0, night_orders: 1 },
      { date: 'b', day_orders: 2, night_orders: 0 },
      { date: 'c', day_orders: 6, night_orders: 0 },
    ]);
    assert.equal(combined[0].orders, 1);
    assert.notEqual(combined[0].state, 'zero');
    assert.deepEqual(
      classifyDayOrders(days([2, 6])).map((day) => day.state),
      ['normal', 'normal']
    );
  });

  it('handles empty and all-zero inputs and preserves date order', () => {
    assert.deepEqual(classifyDayOrders([]), []);
    const input = days([0, 0, 0, 0, 0, 0, 0]);
    const result = classifyDayOrders(input);
    assert.deepEqual(result.map((day) => day.state), Array(7).fill('zero'));
    assert.deepEqual(result.map((day) => day.date), input.map((day) => day.date));
  });

  it('fails closed for invalid counts and unsafe threshold products', () => {
    assert.throws(() => classifyDayOrders([{ date: 'a', day_orders: -1, night_orders: 0 }]), RangeError);
    assert.throws(() => classifyDayOrders([{ date: 'a', day_orders: 1.5, night_orders: 0 }]), RangeError);
    assert.throws(
      () =>
        classifyDayOrders([
          { date: 'a', day_orders: Number.MAX_SAFE_INTEGER, night_orders: 0 },
          { date: 'b', day_orders: 1, night_orders: 0 },
        ]),
      RangeError
    );
  });
});
