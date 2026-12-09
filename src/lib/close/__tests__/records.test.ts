import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildCloseInput, weekEndOf, type AdvanceRecord, type InvoiceLineRecord, type VendorChargeRecord, type WeekRecord } from '../records.ts';

const WEEK: WeekRecord = {
  id: 'wk-1',
  vendor_id: 'v-1',
  project_id: 'pr-1',
  week_start: '2026-12-06',
  week_end: '2026-12-12',
  state: 'open',
  created_at: '2026-12-06T00:00:00.000Z',
  updated_at: '2026-12-06T00:00:00.000Z',
};

function invoiceLine(overrides: Partial<InvoiceLineRecord> = {}): InvoiceLineRecord {
  return {
    id: 'il-1',
    week_id: 'wk-1',
    applicant_id: 'c-1',
    platform_code: 'AMZ-1014',
    worked_piasters: 400_000,
    dues_piasters: 10_000,
    allowances_piasters: 15_000,
    bonus_piasters: 20_000,
    vendor_percent_bp: 1250,
    ...overrides,
  };
}

function charge(overrides: Partial<VendorChargeRecord> = {}): VendorChargeRecord {
  return {
    id: 'vc-1',
    week_id: 'wk-1',
    applicant_id: 'c-1',
    kind: 'one_off_deduction',
    amount_piasters: 25_000,
    advance_id: null,
    note: '',
    ...overrides,
  };
}

function advance(overrides: Partial<AdvanceRecord> = {}): AdvanceRecord {
  return {
    id: 'adv-1',
    vendor_id: 'v-1',
    applicant_id: 'c-2',
    total_piasters: 90_000,
    installments: 3,
    start_week: '2026-12-06',
    ...overrides,
  };
}

describe('week dates', () => {
  it('ends a week on the Saturday after its Sunday', () => {
    assert.equal(weekEndOf('2026-12-06'), '2026-12-12');
  });
});

describe('buildCloseInput', () => {
  it('maps stored rows to the engine, keeping the unmatched line', () => {
    const input = buildCloseInput(WEEK, [invoiceLine(), invoiceLine({ id: 'il-2', applicant_id: null, platform_code: 'AMZ-9' })], [charge()], []);
    assert.equal(input.weekStart, WEEK.week_start);
    assert.deepEqual(
      input.invoiceLines.map((line) => [line.id, line.courierId, line.vendorPercentBp]),
      [
        ['il-1', 'c-1', 1250],
        ['il-2', null, 1250],
      ]
    );
    assert.deepEqual(input.charges, [
      { id: 'vc-1', courierId: 'c-1', weekStart: WEEK.week_start, kind: 'one_off_deduction', amountPiasters: 25_000, advanceId: null },
    ]);
  });

  it('drops rows that belong to another week', () => {
    const input = buildCloseInput(WEEK, [invoiceLine({ id: 'il-3', week_id: 'wk-other' })], [charge({ id: 'vc-3', week_id: 'wk-other' })], []);
    assert.deepEqual(input.invoiceLines, []);
    assert.deepEqual(input.charges, []);
  });

  it('does not generate an installment for an advance that already has a charge this week', () => {
    const explicit = charge({ id: 'vc-adv', applicant_id: 'c-2', kind: 'advance_installment', amount_piasters: 30_000, advance_id: 'adv-1' });
    const input = buildCloseInput(WEEK, [invoiceLine()], [explicit], [advance()]);
    assert.deepEqual(input.advances, []);
    assert.equal(input.charges.length, 1);
  });

  it('generates the installment when the advance has no charge in this week', () => {
    const input = buildCloseInput(WEEK, [invoiceLine()], [], [advance()]);
    assert.deepEqual(input.advances, [
      { id: 'adv-1', courierId: 'c-2', totalPiasters: 90_000, installments: 3, startWeek: '2026-12-06' },
    ]);
  });

  it('ignores another company\u2019s advances', () => {
    const input = buildCloseInput(WEEK, [invoiceLine()], [], [advance({ vendor_id: 'v-2' })]);
    assert.deepEqual(input.advances, []);
  });
});
