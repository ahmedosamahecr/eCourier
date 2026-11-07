import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { couponProblem, couponState, discountFor, normalizeCouponCode, type CouponFacts } from '../coupons.ts';

const NOW = Date.UTC(2026, 5, 15);
const DAY = 24 * 60 * 60 * 1000;
const iso = (days: number) => new Date(NOW + days * DAY).toISOString();

const base: CouponFacts = {
  discount: { type: 'percent', percent: 20 },
  plan_ids: null,
  interval: null,
  starts_at: iso(-10),
  ends_at: iso(10),
  max_redemptions: 2,
  once_per_tenant: true,
  is_active: true,
};
const ctx = { planId: 'pl-a', interval: 'monthly' as const, vendorId: 'v-1', now: NOW, redemptions: [] as { vendor_id: string }[] };

describe('normalizeCouponCode', () => {
  it('removes spaces and uppercases', () => {
    assert.equal(normalizeCouponCode(' welcome 20 '), 'WELCOME20');
  });
});

describe('couponProblem', () => {
  it('accepts a valid coupon', () => {
    assert.equal(couponProblem(base, ctx), null);
  });
  it('names each refusal', () => {
    assert.equal(couponProblem({ ...base, is_active: false }, ctx), 'inactive');
    assert.equal(couponProblem({ ...base, starts_at: iso(1) }, ctx), 'not_started');
    assert.equal(couponProblem({ ...base, ends_at: iso(0) }, ctx), 'ended');
    assert.equal(couponProblem({ ...base, plan_ids: ['pl-b'] }, ctx), 'plan');
    assert.equal(couponProblem({ ...base, interval: 'annual' }, ctx), 'interval');
    assert.equal(couponProblem(base, { ...ctx, redemptions: [{ vendor_id: 'v-8' }, { vendor_id: 'v-9' }] }), 'exhausted');
    assert.equal(couponProblem(base, { ...ctx, redemptions: [{ vendor_id: 'v-1' }] }), 'already_used');
    assert.equal(couponProblem({ ...base, once_per_tenant: false }, { ...ctx, redemptions: [{ vendor_id: 'v-1' }] }), null);
  });
  it('accepts an annual-only coupon on an annual subscription', () => {
    assert.equal(couponProblem({ ...base, interval: 'annual' }, { ...ctx, interval: 'annual' }), null);
  });
});

describe('discountFor', () => {
  it('floors percentages and caps fixed amounts, always integers', () => {
    assert.equal(discountFor({ type: 'percent', percent: 20 }, 99_900), 19_980);
    assert.equal(discountFor({ type: 'percent', percent: 33 }, 1_001), 330);
    assert.equal(discountFor({ type: 'percent', percent: 100 }, 49_900), 49_900);
    assert.equal(discountFor({ type: 'fixed', amount_piasters: 50_000 }, 999_000), 50_000);
    assert.equal(discountFor({ type: 'fixed', amount_piasters: 50_000 }, 20_000), 20_000);
    for (const value of [discountFor({ type: 'percent', percent: 7 }, 12_345), discountFor({ type: 'fixed', amount_piasters: 3 }, 2)]) {
      assert.ok(Number.isInteger(value));
    }
  });
});

describe('couponState', () => {
  it('derives the table state', () => {
    assert.equal(couponState(base, 0, NOW), 'active');
    assert.equal(couponState({ ...base, is_active: false }, 0, NOW), 'inactive');
    assert.equal(couponState({ ...base, starts_at: iso(2) }, 0, NOW), 'not_started');
    assert.equal(couponState({ ...base, ends_at: iso(-1) }, 0, NOW), 'ended');
    assert.equal(couponState(base, 2, NOW), 'exhausted');
    assert.equal(couponState({ ...base, max_redemptions: null }, 999, NOW), 'active');
  });
});
