import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addWeeks,
  closeWeek,
  invoiceTotal,
  isWeekStart,
  nextCloseVersion,
  scheduleAdvance,
  vendorShare,
  type Advance,
  type InvoiceLine,
  type VendorCharge,
} from '../engine.ts';

const WEEK = '2026-12-06'; // a Sunday
const NEXT_WEEK = '2026-12-13';

function line(overrides: Partial<InvoiceLine> = {}): InvoiceLine {
  return {
    id: 'inv-1',
    courierId: 'c-1',
    platformCode: 'AMZ-1014',
    workedPiasters: 50000,
    duesPiasters: 1000,
    allowancesPiasters: 2000,
    bonusPiasters: 3000,
    vendorPercentBp: 1250,
    ...overrides,
  };
}

function charge(overrides: Partial<VendorCharge> = {}): VendorCharge {
  return {
    id: 'ch-1',
    courierId: 'c-1',
    weekStart: WEEK,
    kind: 'one_off_deduction',
    amountPiasters: 5000,
    ...overrides,
  };
}

describe('week dates', () => {
  it('accepts a Sunday as a week start and rejects the other days', () => {
    assert.equal(isWeekStart(WEEK), true);
    assert.equal(isWeekStart('2026-12-07'), false);
  });

  it('adds weeks without drifting across a daylight-saving change', () => {
    assert.equal(addWeeks('2026-10-25', 1), '2026-11-01');
    assert.equal(addWeeks(WEEK, 3), '2026-12-27');
  });

  it('refuses a week that does not start on Sunday', () => {
    assert.throws(() => closeWeek({ weekStart: '2026-12-07', invoiceLines: [line()], charges: [] }));
  });
});

describe('invoice amounts', () => {
  it('adds worked amount, dues, allowances and bonus', () => {
    assert.equal(invoiceTotal(line()), 56000);
  });

  it('carries the vendor percentage as whole piasters', () => {
    assert.equal(vendorShare(56000, 1250), 7000);
    assert.equal(vendorShare(12345, 1250), 1543); // 1543.125 rounds down
    assert.equal(vendorShare(12345, 0), 0);
  });

  it('rejects fractional or negative money', () => {
    assert.throws(() => invoiceTotal(line({ workedPiasters: 10.5 })));
    assert.throws(() => invoiceTotal(line({ bonusPiasters: -1 })));
    assert.throws(() => vendorShare(1000, 10001));
  });
});

describe('vendor charges', () => {
  it('subtracts a one-off deduction from its own week', () => {
    const result = closeWeek({ weekStart: WEEK, invoiceLines: [line()], charges: [charge()] });
    assert.equal(result.lines[0]?.chargesTotalPiasters, 5000);
    assert.equal(result.lines[0]?.netPiasters, 51000);
  });

  it('ignores a charge dated in another week and reports it', () => {
    const result = closeWeek({
      weekStart: WEEK,
      invoiceLines: [line()],
      charges: [charge({ id: 'ch-2', weekStart: NEXT_WEEK })],
    });
    assert.equal(result.lines[0]?.chargesTotalPiasters, 0);
    assert.deepEqual(result.issues, ['charge_outside_week:ch-2']);
    assert.equal(result.totals.issueCount, 1);
  });

  it('flags a charge against a courier who has no invoice line instead of dropping it', () => {
    const result = closeWeek({
      weekStart: WEEK,
      invoiceLines: [line()],
      charges: [charge({ id: 'ch-3', courierId: 'c-9' })],
    });
    assert.equal(result.totals.issueCount, 1);
    assert.deepEqual(result.issues, ['charge_without_invoice_line:c-9']);
    assert.deepEqual(result.lines[0]?.issues, []);
  });

  it('flags a week whose deductions exceed the invoice', () => {
    const result = closeWeek({ weekStart: WEEK, invoiceLines: [line()], charges: [charge({ amountPiasters: 60000 })] });
    assert.equal(result.lines[0]?.netPiasters, -4000);
    assert.deepEqual(result.lines[0]?.issues, ['charges_exceed_invoice']);
  });
});

describe('advances', () => {
  const advance: Advance = {
    id: 'adv-1',
    courierId: 'c-1',
    totalPiasters: 10000,
    installments: 3,
    startWeek: WEEK,
  };

  it('splits an advance across weeks and keeps the total exact', () => {
    const charges = scheduleAdvance(advance);
    assert.deepEqual(
      charges.map((item) => [item.weekStart, item.amountPiasters]),
      [
        [WEEK, 3334],
        [NEXT_WEEK, 3333],
        ['2026-12-20', 3333],
      ]
    );
    assert.equal(
      charges.reduce((sum, item) => sum + item.amountPiasters, 0),
      advance.totalPiasters
    );
  });

  it('charges only the installment that lands in the closed week', () => {
    const result = closeWeek({ weekStart: WEEK, invoiceLines: [line()], charges: [], advances: [advance] });
    assert.equal(result.lines[0]?.chargesTotalPiasters, 3334);
    assert.equal(result.lines[0]?.netPiasters, 56000 - 3334);
    // Later installments belong to later weeks; they are not issues in this one.
    assert.deepEqual(result.issues, []);
    assert.equal(result.totals.issueCount, 0);
  });

  it('refuses an advance that starts mid-week or has no installments', () => {
    assert.throws(() => scheduleAdvance({ ...advance, startWeek: '2026-12-07' }));
    assert.throws(() => scheduleAdvance({ ...advance, installments: 0 }));
    assert.throws(() => scheduleAdvance({ ...advance, totalPiasters: 0 }));
  });
});

describe('the close as a whole', () => {
  it('sums line totals, never loses a piaster, and leaves the input untouched', () => {
    const invoiceLines = [
      line({ id: 'inv-1', courierId: 'c-1' }),
      line({ id: 'inv-2', courierId: 'c-2', platformCode: 'AMZ-1015', workedPiasters: 33333 }),
    ];
    const charges = [charge({ id: 'ch-1', courierId: 'c-1' }), charge({ id: 'ch-2', courierId: 'c-2', amountPiasters: 333 })];
    const frozen = JSON.stringify({ invoiceLines, charges });

    const result = closeWeek({ weekStart: WEEK, invoiceLines, charges });

    assert.equal(JSON.stringify({ invoiceLines, charges }), frozen);
    assert.equal(result.totals.lineCount, 2);
    assert.equal(result.totals.issueCount, 0);
    assert.equal(
      result.totals.netPiasters,
      result.lines.reduce((sum, item) => sum + item.netPiasters, 0)
    );
    assert.equal(
      result.totals.netPiasters,
      result.totals.invoiceTotalPiasters - result.totals.chargesTotalPiasters
    );
  });

  it('surfaces an unmatched invoice line with a null courier and still counts it', () => {
    const result = closeWeek({
      weekStart: WEEK,
      invoiceLines: [line(), line({ id: 'inv-2', courierId: null, platformCode: 'AMZ-9999' })],
      charges: [],
    });
    const unmatched = result.lines.find((item) => item.courierId === null);
    assert.ok(unmatched);
    assert.deepEqual(unmatched.issues, ['unmatched_invoice_line']);
    assert.equal(result.totals.lineCount, 2);
    assert.equal(result.totals.issueCount, 1);
  });

  it('refuses two invoice lines for the same courier in one week', () => {
    assert.throws(() =>
      closeWeek({ weekStart: WEEK, invoiceLines: [line(), line({ id: 'inv-2' })], charges: [] })
    );
  });

  it('orders lines deterministically so a recomputed week matches its snapshot', () => {
    const invoiceLines = [
      line({ id: 'inv-3', courierId: 'c-3', platformCode: 'AMZ-3' }),
      line({ id: 'inv-1', courierId: 'c-1' }),
      line({ id: 'inv-2', courierId: 'c-2', platformCode: 'AMZ-2' }),
    ];
    const first = closeWeek({ weekStart: WEEK, invoiceLines, charges: [] });
    const second = closeWeek({ weekStart: WEEK, invoiceLines: [...invoiceLines].reverse(), charges: [] });
    assert.deepEqual(first, second);
    assert.deepEqual(
      first.lines.map((item) => item.courierId),
      ['c-1', 'c-2', 'c-3']
    );
  });

  it('numbers a reopened week as the next version', () => {
    assert.equal(nextCloseVersion([]), 1);
    assert.equal(nextCloseVersion([1]), 2);
    assert.equal(nextCloseVersion([1, 2, 3]), 4);
  });
});
