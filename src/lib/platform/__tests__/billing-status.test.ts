import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { effectiveStatus, statusActionProblem, statusAfterAction, statusAfterReactivate, type StatusFacts } from '../billing.ts';

const NOW = Date.UTC(2026, 5, 15, 12);
const DAY = 24 * 60 * 60 * 1000;
const at = (offsetDays: number) => new Date(NOW + offsetDays * DAY).toISOString();

const facts = (subscription_status: StatusFacts['subscription_status'], trialDays: number, periodDays: number | null): StatusFacts => ({
  subscription_status,
  trial_ends_at: at(trialDays),
  subscription_ends_at: periodDays === null ? null : at(periodDays),
});

describe('effectiveStatus', () => {
  it('keeps a running trial or period as stored', () => {
    assert.deepEqual(effectiveStatus(facts('trial', 3, null), NOW), { status: 'trial', stale: false });
    assert.deepEqual(effectiveStatus(facts('active', -30, 10), NOW), { status: 'active', stale: false });
  });

  it('shows a passed trial or period as expired and stale, without writing it', () => {
    assert.deepEqual(effectiveStatus(facts('trial', -1, null), NOW), { status: 'expired', stale: true });
    assert.deepEqual(effectiveStatus(facts('active', -40, -1), NOW), { status: 'expired', stale: true });
  });

  it('treats an active subscription without an end date as running', () => {
    assert.deepEqual(effectiveStatus(facts('active', -40, null), NOW), { status: 'active', stale: false });
  });

  it('never marks expired or suspended as stale', () => {
    assert.deepEqual(effectiveStatus(facts('expired', -40, -3), NOW), { status: 'expired', stale: false });
    assert.deepEqual(effectiveStatus(facts('suspended', -10, null), NOW), { status: 'suspended', stale: false });
  });
});

describe('reactivation derives the status from the dates', () => {
  it('returns to active when a paid period is still running', () => {
    assert.equal(statusAfterReactivate(facts('suspended', -40, 5), NOW), 'active');
  });
  it('returns to trial when the trial is still running and nothing was paid', () => {
    assert.equal(statusAfterReactivate(facts('suspended', 4, null), NOW), 'trial');
  });
  it('returns to expired otherwise', () => {
    assert.equal(statusAfterReactivate(facts('suspended', -10, null), NOW), 'expired');
    assert.equal(statusAfterReactivate(facts('suspended', -40, -2), NOW), 'expired');
  });
});

describe('status actions', () => {
  it('suspends anything not already suspended', () => {
    for (const status of ['trial', 'active', 'expired'] as const) assert.equal(statusActionProblem('suspend', facts(status, 3, 3), NOW), null, status);
    assert.notEqual(statusActionProblem('suspend', facts('suspended', 3, null), NOW), null);
    assert.equal(statusAfterAction('suspend', facts('active', -3, 9), NOW), 'suspended');
  });

  it('reactivates suspended tenants only', () => {
    assert.equal(statusActionProblem('reactivate', facts('suspended', 3, null), NOW), null);
    assert.notEqual(statusActionProblem('reactivate', facts('active', -3, 9), NOW), null);
  });

  it('marks expired only what is stale', () => {
    assert.equal(statusActionProblem('mark_expired', facts('trial', -1, null), NOW), null);
    assert.equal(statusActionProblem('mark_expired', facts('active', -40, -1), NOW), null);
    assert.notEqual(statusActionProblem('mark_expired', facts('trial', 2, null), NOW), null);
    assert.notEqual(statusActionProblem('mark_expired', facts('expired', -40, -1), NOW), null);
    assert.notEqual(statusActionProblem('mark_expired', facts('suspended', -40, -1), NOW), null);
    assert.equal(statusAfterAction('mark_expired', facts('trial', -1, null), NOW), 'expired');
  });
});
