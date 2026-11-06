import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { maskAccount, readPayTerms, readPayoutInput, readPayslipWeekInput, readProjectInput, readServiceInput } from '../rules.ts';

const TERMS = { daily_piasters: '100', day_order_piasters: '50', night_enabled: true, night_order_piasters: '70', day_window_start: '08:00', day_window_end: '20:00' };

describe('readPayTerms', () => {
  it('parses typed pounds into piasters', () => {
    const read = readPayTerms(TERMS);
    assert.equal(read.ok, true);
    if (read.ok) {
      assert.equal(read.value.daily_piasters, 10_000);
      assert.equal(read.value.night_order_piasters, 7_000);
    }
  });

  it('accepts integer piasters too (stored shape)', () => {
    const read = readPayTerms({ ...TERMS, daily_piasters: 10_000, day_order_piasters: 5_000, night_order_piasters: 7_000 });
    assert.equal(read.ok && read.value.daily_piasters, 10_000);
  });

  it('refuses terms that pay nothing, bad clock times and a night rate of zero', () => {
    assert.equal(readPayTerms({ ...TERMS, daily_piasters: '', day_order_piasters: '', night_enabled: false }).ok, false);
    assert.equal(readPayTerms({ ...TERMS, day_window_start: '8:00' }).ok, false);
    assert.equal(readPayTerms({ ...TERMS, night_enabled: true, night_order_piasters: '' }).ok, false);
    const same = readPayTerms({ ...TERMS, day_window_end: '08:00' });
    assert.equal(same.ok, false);
    if (!same.ok) assert.equal(same.error.field, 'terms.day_window_end');
  });

  it('zeroes the night rate when night is disabled', () => {
    const read = readPayTerms({ ...TERMS, night_enabled: false });
    assert.equal(read.ok && read.value.night_order_piasters, 0);
  });
});

describe('readProjectInput / readServiceInput', () => {
  it('needs a name and valid terms; client name falls back to the project name', () => {
    const read = readProjectInput({ name: ' Amazon  Now ', default_terms: TERMS });
    assert.equal(read.ok, true);
    if (read.ok) assert.equal(read.value.client_name, 'Amazon Now');
    assert.equal(readProjectInput({ name: 'A', default_terms: TERMS }).ok, false);
    assert.equal(readProjectInput({ name: 'Amazon', default_terms: null }).ok, false);
  });

  it('services need a positive weekly fee', () => {
    assert.equal(readServiceInput({ name: 'تأمين صحي', weekly_fee_piasters: '50' }).ok, true);
    assert.equal(readServiceInput({ name: 'تأمين صحي', weekly_fee_piasters: '0' }).ok, false);
    assert.equal(readServiceInput({ name: 'تأمين صحي' }).ok, false);
  });
});

describe('readPayslipWeekInput', () => {
  const body = {
    applicant_id: 'a-014',
    week_start: '2026-10-04',
    days: [
      { date: '2026-10-05', day_orders: '12', night_orders: 3 },
      { date: '2026-10-06', day_orders: 9 },
    ],
    extras: { tips_piasters: '10', distance_piasters: '138', other_earning_piasters: '20', other_earning_note: 'مكافأة', deductions: [{ label: 'جزاء', amount_piasters: '25', reason: 'تأخير يومين' }] },
  };

  it('reads days and extras in piasters', () => {
    const read = readPayslipWeekInput(body);
    assert.equal(read.ok, true);
    if (read.ok) {
      assert.deepEqual(read.value.days[0], { date: '2026-10-05', day_orders: 12, night_orders: 3 });
      assert.equal(read.value.days[1].night_orders, 0);
      assert.equal(read.value.extras.tips_piasters, 1_000);
      assert.equal(read.value.extras.distance_piasters, 13_800);
      assert.equal(read.value.extras.deductions[0].amount_piasters, 2_500);
    }
  });

  it('rejects a non-Sunday week, days outside it, duplicates and nonsense counts', () => {
    assert.equal(readPayslipWeekInput({ ...body, week_start: '2026-10-05' }).ok, false);
    assert.equal(readPayslipWeekInput({ ...body, days: [{ date: '2026-10-11', day_orders: 1 }] }).ok, false);
    assert.equal(readPayslipWeekInput({ ...body, days: [{ date: '2026-10-05', day_orders: 1 }, { date: '2026-10-05', day_orders: 2 }] }).ok, false);
    assert.equal(readPayslipWeekInput({ ...body, days: [{ date: '2026-10-05', day_orders: -1 }] }).ok, false);
    assert.equal(readPayslipWeekInput({ ...body, days: [{ date: '2026-10-05', day_orders: 'abc' }] }).ok, false);
  });

  it('requires a note with "other earning" and a reason with a deduction', () => {
    const noNote = readPayslipWeekInput({ ...body, extras: { other_earning_piasters: '20' } });
    assert.equal(noNote.ok, false);
    if (!noNote.ok) assert.equal(noNote.error.field, 'extras.other_earning_note');
    const noReason = readPayslipWeekInput({ ...body, extras: { deductions: [{ label: 'جزاء', amount_piasters: '25', reason: '' }] } });
    assert.equal(noReason.ok, false);
  });
});

describe('payout', () => {
  it('needs an account for every method but cash', () => {
    assert.equal(readPayoutInput({ payout_method: 'cash' }).ok, true);
    assert.equal(readPayoutInput({ payout_method: 'vodafone_cash' }).ok, false);
    const ok = readPayoutInput({ payout_method: 'vodafone_cash', payout_account: '01012345678' });
    assert.equal(ok.ok && ok.value.payout_account, '01012345678');
    assert.equal(readPayoutInput({ payout_method: 'paypal' }).ok, false);
    const cleared = readPayoutInput({ payout_method: null });
    assert.equal(cleared.ok && cleared.value.payout_method, null);
  });

  it('masks accounts to the last 4', () => {
    assert.equal(maskAccount('01012345678'), '••••5678');
    assert.equal(maskAccount(null), '—');
    assert.equal(maskAccount('1234'), '1234');
  });
});
