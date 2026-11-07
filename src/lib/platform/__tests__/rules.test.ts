import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  RESERVED_SLUGS,
  adminPasswordProblem,
  readCouponInput,
  readDateOnly,
  readNewOperator,
  readOperatorPatch,
  readPaymentInput,
  readPlanInput,
  readReason,
  slugProblem,
} from '../rules.ts';

describe('reasons', () => {
  it('accept 5 to 300 characters after trimming and collapsing spaces', () => {
    const read = readReason('  طلب   العميل  ');
    assert.deepEqual(read, { ok: true, value: 'طلب العميل' });
    assert.equal(readReason('abc').ok, false);
    assert.equal(readReason('x'.repeat(301)).ok, false);
    assert.equal(readReason(undefined).ok, false);
    assert.equal(readReason(42).ok, false);
  });
});

describe('operator passwords', () => {
  it('need 12+ characters with letters and digits', () => {
    assert.notEqual(adminPasswordProblem('abc123'), null);
    assert.notEqual(adminPasswordProblem('abcdefghijklm'), null);
    assert.notEqual(adminPasswordProblem('1234567890123'), null);
    assert.equal(adminPasswordProblem('platform-ops-2026'), null);
  });
});

describe('operator input', () => {
  it('normalizes a new operator and requires a known role', () => {
    const read = readNewOperator({ name: '  سارة   علي ', email: ' Sara@Ecourier.App ', role: 'support' });
    assert.deepEqual(read, { ok: true, value: { name: 'سارة علي', email: 'sara@ecourier.app', role: 'support' } });
    const noRole = readNewOperator({ name: 'سارة علي', email: 'sara@ecourier.app' });
    assert.equal(noRole.ok === false && noRole.error.field, 'role');
    const staffRole = readNewOperator({ name: 'سارة علي', email: 'sara@ecourier.app', role: 'supervisor_full' });
    assert.equal(staffRole.ok === false && staffRole.error.field, 'role');
    const badEmail = readNewOperator({ name: 'سارة علي', email: 'not-an-email', role: 'support' });
    assert.equal(badEmail.ok === false && badEmail.error.field, 'email');
  });

  it('requires a reason only when access changes', () => {
    assert.deepEqual(readOperatorPatch({ name: 'اسم جديد' }), { ok: true, value: { patch: { name: 'اسم جديد' }, reason: null } });
    const noReason = readOperatorPatch({ role: 'support' });
    assert.equal(noReason.ok === false && noReason.error.field, 'reason');
    assert.deepEqual(readOperatorPatch({ is_active: false, reason: 'ترك العمل' }), { ok: true, value: { patch: { is_active: false }, reason: 'ترك العمل' } });
    assert.equal(readOperatorPatch({}).ok, false);
    assert.equal(readOperatorPatch({ is_active: 'no', reason: 'ترك العمل' }).ok, false);
  });
});

describe('tenant slugs', () => {
  it('accept 3 to 40 lowercase Latin letters, digits and single hyphens', () => {
    assert.equal(slugProblem('fast-delivery'), null);
    assert.equal(slugProblem('  Fast-Delivery '), null);
    for (const bad of ['ab', '-abc', 'abc-', 'a--b', 'شركة', 'a'.repeat(41), 'with space']) assert.notEqual(slugProblem(bad), null, bad);
  });

  it('keep platform paths reserved', () => {
    for (const reserved of RESERVED_SLUGS) assert.equal(slugProblem(reserved), 'هذا الرابط محجوز للمنصة', reserved);
  });
});

describe('form dates', () => {
  it('read YYYY-MM-DD as midnight UTC and refuse impossible dates', () => {
    assert.equal(readDateOnly('2026-02-28'), '2026-02-28T00:00:00.000Z');
    assert.equal(readDateOnly('2026-02-30'), null);
    assert.equal(readDateOnly('28/02/2026'), null);
    assert.equal(readDateOnly(20260228), null);
  });
});

describe('plan input', () => {
  const full = { code: ' Growth ', name: 'نمو', monthly_price_piasters: 99_900, annual_price_piasters: 999_000, trial_days: 14, entitlements: { max_active_couriers: 50 } };

  it('reads a full plan, lowercasing the code and defaulting the order', () => {
    const read = readPlanInput(full, false);
    assert.equal(read.ok, true);
    if (read.ok) {
      assert.equal(read.value.code, 'growth');
      assert.equal(read.value.description, '');
      assert.equal(read.value.sort_order, 0);
      assert.deepEqual(read.value.entitlements, { max_active_couriers: 50 });
    }
  });

  it('refuses fractional piasters, a code change, and out-of-range trial days', () => {
    const fraction = readPlanInput({ ...full, monthly_price_piasters: 999.5 }, false);
    assert.equal(fraction.ok === false && fraction.error.field, 'monthly_price_piasters');
    const code = readPlanInput({ code: 'other' }, true);
    assert.equal(code.ok === false && code.error.field, 'code');
    const days = readPlanInput({ trial_days: 91 }, true);
    assert.equal(days.ok === false && days.error.field, 'trial_days');
  });

  it('reads only the keys a partial update sends', () => {
    assert.deepEqual(readPlanInput({ name: '  باقة   النمو ' }, true), { ok: true, value: { name: 'باقة النمو' } });
  });
});

describe('coupon input', () => {
  const base = { code: ' welcome 20 ', discount_type: 'percent', percent: 20, starts_on: '2026-01-01' };

  it('normalizes the code and stores the end date as inclusive', () => {
    const read = readCouponInput({ ...base, ends_on: '2026-01-31' });
    assert.equal(read.ok, true);
    if (read.ok) {
      assert.equal(read.value.code, 'WELCOME20');
      assert.equal(read.value.starts_at, '2026-01-01T00:00:00.000Z');
      assert.equal(read.value.ends_at, '2026-02-01T00:00:00.000Z');
      assert.equal(read.value.plan_ids, null);
      assert.equal(read.value.once_per_tenant, true);
    }
  });

  it('refuses a bad percent, a fractional fixed amount, an empty plan list, and an end before the start', () => {
    const percent = readCouponInput({ ...base, percent: 0 });
    assert.equal(percent.ok === false && percent.error.field, 'percent');
    const fixed = readCouponInput({ ...base, discount_type: 'fixed', amount_piasters: 10.5 });
    assert.equal(fixed.ok === false && fixed.error.field, 'amount_piasters');
    const plans = readCouponInput({ ...base, plan_ids: [] });
    assert.equal(plans.ok === false && plans.error.field, 'plan_ids');
    const ends = readCouponInput({ ...base, starts_on: '2026-02-01', ends_on: '2026-01-31' });
    assert.equal(ends.ok === false && ends.error.field, 'ends_on');
  });
});

describe('payment input', () => {
  const now = Date.parse('2026-03-10T12:00:00.000Z');
  const base = { kind: 'payment', amount_piasters: 99_900, payment_method: 'instapay', paid_on: '2026-03-10' };

  it('reads a payment in integer piasters and extends the period by default', () => {
    const read = readPaymentInput(base, now);
    assert.equal(read.ok, true);
    if (read.ok) {
      assert.equal(read.value.paid_at, '2026-03-10T00:00:00.000Z');
      assert.equal(read.value.extend, true);
      assert.equal(read.value.note, null);
    }
  });

  it('refuses fractions, future dates and unknown methods; a failure needs a reason and never extends', () => {
    const fraction = readPaymentInput({ ...base, amount_piasters: 999.99 }, now);
    assert.equal(fraction.ok === false && fraction.error.field, 'amount_piasters');
    const future = readPaymentInput({ ...base, paid_on: '2026-03-11' }, now);
    assert.equal(future.ok === false && future.error.field, 'paid_on');
    const method = readPaymentInput({ ...base, payment_method: 'bitcoin' }, now);
    assert.equal(method.ok === false && method.error.field, 'payment_method');
    const noReason = readPaymentInput({ ...base, kind: 'failure' }, now);
    assert.equal(noReason.ok === false && noReason.error.field, 'note');
    const failure = readPaymentInput({ ...base, kind: 'failure', note: 'رصيد المحفظة غير كافٍ', extend: true }, now);
    assert.equal(failure.ok && failure.value.extend, false);
  });
});
