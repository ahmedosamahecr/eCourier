import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { attentionQueue, buildTenantRow, queryTenants, readTenantQuery, type TenantSource } from '../queries.ts';

const NOW = Date.UTC(2026, 5, 15);
const DAY = 24 * 60 * 60 * 1000;
const iso = (days: number) => new Date(NOW + days * DAY).toISOString();

const tenant = (id: string, name: string, status: TenantSource['vendor']['subscription_status'], trialDays: number, periodDays: number | null, createdDays: number, price = 10_000): TenantSource => ({
  vendor: { id, company_name: name, slug: id, email: `${id}@x.eg`, owner_name: 'o', phone: '0', theme_color: '#000000', created_at: iso(createdDays), subscription_status: status, trial_ends_at: iso(trialDays), subscription_ends_at: periodDays === null ? null : iso(periodDays) },
  subscription: { plan_id: id === 'b' ? 'pl-2' : 'pl-1', billing_interval: 'monthly', price_piasters: price },
  planName: 'p',
  activeCouriers: 0,
  applicants30d: 0,
});

const rows = [
  buildTenantRow(tenant('a', 'ألف', 'trial', 3, null, -10), NOW),
  buildTenantRow(tenant('b', 'باء', 'active', -40, 20, -60, 30_000), NOW),
  buildTenantRow(tenant('c', 'جيم', 'active', -40, -2, -90), NOW),
  buildTenantRow(tenant('d', 'دال', 'suspended', -5, null, -5), NOW),
];

describe('tenant rows', () => {
  it('derive effective status, MRR only for active, and the relevant end date', () => {
    const [a, b, c] = rows;
    assert.deepEqual([a.status, a.stale, a.days_left, a.mrr_piasters], ['trial', false, 3, 0]);
    assert.deepEqual([b.status, b.mrr_piasters], ['active', 30_000]);
    assert.deepEqual([c.status, c.stale, c.mrr_piasters], ['expired', true, 0]);
  });
});

describe('readTenantQuery', () => {
  it('falls back to safe defaults', () => {
    assert.deepEqual(readTenantQuery({ status: 'weird', sort: 'x', page: '-3' }), { q: '', status: 'all', plan: 'all', sort: 'signup', dir: 'desc', page: 1 });
    assert.equal(readTenantQuery({ sort: 'trial_end' }).dir, 'asc');
  });
});

describe('queryTenants', () => {
  it('searches, filters by status and plan, and counts by effective status', () => {
    const all = queryTenants(rows, readTenantQuery({}));
    assert.deepEqual(all.counts, { all: 4, trial: 1, active: 1, expired: 1, suspended: 1 });
    assert.deepEqual(queryTenants(rows, readTenantQuery({ q: 'باء' })).rows.map((r) => r.id), ['b']);
    assert.deepEqual(queryTenants(rows, readTenantQuery({ status: 'expired' })).rows.map((r) => r.id), ['c']);
    assert.deepEqual(queryTenants(rows, readTenantQuery({ plan: 'pl-2' })).rows.map((r) => r.id), ['b']);
  });
  it('sorts by signup, MRR and trial end', () => {
    assert.deepEqual(queryTenants(rows, readTenantQuery({})).rows.map((r) => r.id), ['d', 'a', 'b', 'c']);
    assert.equal(queryTenants(rows, readTenantQuery({ sort: 'mrr' })).rows[0].id, 'b');
    assert.equal(queryTenants(rows, readTenantQuery({ sort: 'trial_end' })).rows[0].id, 'b');
  });
});

describe('attentionQueue', () => {
  const staff = [
    { vendor_id: 'a', is_owner: true, is_active: true },
    { vendor_id: 'b', is_owner: true, is_active: false },
    { vendor_id: 'c', is_owner: true, is_active: true },
    { vendor_id: 'd', is_owner: true, is_active: true },
  ];
  const payments = [
    { vendor_id: 'd', status: 'failed', paid_at: iso(-3) },
    { vendor_id: 'c', status: 'failed', paid_at: iso(-30) },
  ];
  const queue = attentionQueue(rows, payments, staff, NOW);
  const reasons = queue.map((i) => `${i.vendor_id}:${i.reason}`);
  it('covers the five reasons', () => {
    assert.ok(reasons.includes('a:trial_ending'));
    assert.ok(reasons.includes('b:no_active_owner'));
    assert.ok(reasons.includes('c:stale'));
    assert.ok(reasons.includes('d:payment_failed'));
    assert.ok(!reasons.includes('c:payment_failed'), 'old failures are ignored');
    const period = attentionQueue([buildTenantRow(tenant('e', 'هاء', 'active', -40, 4, -50), NOW)], [], [{ vendor_id: 'e', is_owner: true, is_active: true }], NOW);
    assert.deepEqual(period.map((i) => i.reason), ['period_ending']);
  });
  it('orders the most urgent reasons first', () => {
    assert.equal(queue[0].reason, 'stale');
  });
});
