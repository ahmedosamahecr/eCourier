import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addBillingInterval,
  addDays,
  annualSavingsPercent,
  daysLeft,
  extendedPeriodEnd,
  extendedTrialEnd,
  mrrPiasters,
  subscriptionActionProblem,
  type SubscriptionFacts,
} from '../billing.ts';

const NOW = Date.UTC(2026, 5, 15, 10);
const DAY = 24 * 60 * 60 * 1000;
const iso = (days: number) => new Date(NOW + days * DAY).toISOString();

describe('addBillingInterval', () => {
  it('adds calendar months in UTC, clamped to the month end', () => {
    assert.equal(addBillingInterval('2026-01-31T09:00:00.000Z', 'monthly'), '2026-02-28T09:00:00.000Z');
    assert.equal(addBillingInterval('2028-01-31T09:00:00.000Z', 'monthly'), '2028-02-29T09:00:00.000Z');
    assert.equal(addBillingInterval('2026-03-15T00:00:00.000Z', 'monthly'), '2026-04-15T00:00:00.000Z');
    assert.equal(addBillingInterval('2026-12-20T00:00:00.000Z', 'monthly'), '2027-01-20T00:00:00.000Z');
    assert.equal(addBillingInterval('2028-02-29T12:00:00.000Z', 'annual'), '2029-02-28T12:00:00.000Z');
  });
  it('adds days', () => {
    assert.equal(addDays('2026-06-01T00:00:00.000Z', 14), '2026-06-15T00:00:00.000Z');
  });
});

describe('days left', () => {
  it('rounds up partial days and goes negative when past', () => {
    assert.equal(daysLeft(new Date(NOW + 1.2 * DAY).toISOString(), NOW), 2);
    assert.equal(daysLeft(iso(-3), NOW), -3);
    assert.equal(daysLeft(null, NOW), null);
  });
});

describe('prices', () => {
  it('computes annual savings in whole percent', () => {
    assert.equal(annualSavingsPercent({ monthly_price_piasters: 49_900, annual_price_piasters: 499_000 }), 16);
    assert.equal(annualSavingsPercent({ monthly_price_piasters: 10_000, annual_price_piasters: 120_000 }), 0);
    assert.equal(annualSavingsPercent({ monthly_price_piasters: 10_000, annual_price_piasters: 150_000 }), 0);
    assert.equal(annualSavingsPercent({ monthly_price_piasters: 0, annual_price_piasters: 0 }), 0);
  });
  it('turns a subscription into MRR, integer piasters', () => {
    assert.equal(mrrPiasters({ billing_interval: 'monthly', price_piasters: 79_920 }), 79_920);
    assert.equal(mrrPiasters({ billing_interval: 'annual', price_piasters: 999_000 }), 83_250);
    assert.equal(mrrPiasters({ billing_interval: 'annual', price_piasters: 100 }), 8);
  });
});

describe('extensions', () => {
  const facts = (status: SubscriptionFacts['subscription_status'], trial: number, period: number | null, paid = false): SubscriptionFacts => ({
    subscription_status: status,
    trial_ends_at: iso(trial),
    subscription_ends_at: period === null ? null : iso(period),
    paid_before: paid,
  });

  it('extends a trial from its end, or from now when it already ended', () => {
    assert.equal(extendedTrialEnd(facts('trial', 3, null), 7, NOW), iso(10));
    assert.equal(extendedTrialEnd(facts('expired', -5, null), 7, NOW), iso(7));
  });

  it('extends a paid period from its end, or from now when it lapsed', () => {
    assert.equal(extendedPeriodEnd(facts('active', -40, 4), 'monthly', NOW), addBillingInterval(iso(4), 'monthly'));
    assert.equal(extendedPeriodEnd(facts('expired', -40, -3), 'monthly', NOW), addBillingInterval(iso(0), 'monthly'));
  });

  it('allows each subscription action only from its documented states', () => {
    assert.equal(subscriptionActionProblem('extend_trial', facts('trial', 3, null)), null);
    assert.equal(subscriptionActionProblem('extend_trial', facts('expired', -3, null)), null);
    assert.notEqual(subscriptionActionProblem('extend_trial', facts('expired', -40, -3, true)), null);
    assert.notEqual(subscriptionActionProblem('extend_trial', facts('active', -40, 3, true)), null);
    assert.equal(subscriptionActionProblem('end_trial', facts('trial', 3, null)), null);
    assert.notEqual(subscriptionActionProblem('end_trial', facts('active', -40, 3, true)), null);
    assert.equal(subscriptionActionProblem('change_plan', facts('active', -40, 3, true)), null);
    assert.notEqual(subscriptionActionProblem('change_plan', facts('suspended', -40, null)), null);
    assert.equal(subscriptionActionProblem('adjust_period', facts('expired', -40, -3, true)), null);
    assert.notEqual(subscriptionActionProblem('adjust_period', facts('trial', 3, null)), null);
  });
});
