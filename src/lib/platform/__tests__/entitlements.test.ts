import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ENTITLEMENTS,
  ENTITLEMENT_KEYS,
  entitlementChecker,
  parseEntitlementValues,
  parseOverrideValue,
  resolveEntitlements,
  type EntitlementOverride,
} from '../entitlements.ts';

const NOW = Date.UTC(2026, 5, 15);
const override = (key: EntitlementOverride['key'], value: EntitlementOverride['value'], expires_at: string | null = null): EntitlementOverride => ({
  vendor_id: 'v-1',
  key,
  value,
  reason: 'test',
  expires_at,
  created_by: 'op-1',
  created_at: new Date(NOW - 1000).toISOString(),
});
const byKey = (rows: ReturnType<typeof resolveEntitlements>) => Object.fromEntries(rows.map((r) => [r.key, r]));

describe('catalogue', () => {
  it('defines every key once, with a permissive default for its kind', () => {
    assert.equal(ENTITLEMENTS.length, ENTITLEMENT_KEYS.length);
    assert.equal(new Set(ENTITLEMENTS.map((d) => d.key)).size, ENTITLEMENTS.length);
    for (const def of ENTITLEMENTS) assert.equal(def.default, def.kind === 'feature' ? true : null, def.key);
  });
});

describe('resolveEntitlements', () => {
  it('uses override, then plan, then default', () => {
    const rows = byKey(resolveEntitlements({ max_service_zones: 3, payroll_export: false }, [override('payroll_export', true)], NOW));
    assert.deepEqual([rows.payroll_export.value, rows.payroll_export.source, rows.payroll_export.plan_value], [true, 'override', false]);
    assert.deepEqual([rows.max_service_zones.value, rows.max_service_zones.source], [3, 'plan']);
    assert.deepEqual([rows.max_active_couriers.value, rows.max_active_couriers.source], [null, 'default']);
    assert.deepEqual([rows.payroll.value, rows.payroll.source], [true, 'default']);
  });

  it('ignores expired overrides and falls back to the plan', () => {
    const rows = byKey(resolveEntitlements({ max_active_couriers: 25 }, [override('max_active_couriers', 150, new Date(NOW - 1).toISOString())], NOW));
    assert.deepEqual([rows.max_active_couriers.value, rows.max_active_couriers.source, rows.max_active_couriers.override], [25, 'plan', null]);
    const future = byKey(resolveEntitlements({ max_active_couriers: 25 }, [override('max_active_couriers', 150, new Date(NOW + 1000).toISOString())], NOW));
    assert.equal(future.max_active_couriers.value, 150);
  });

  it('treats null as unlimited and lets an override lift or impose a limit', () => {
    const lifted = byKey(resolveEntitlements({ max_staff_accounts: 3 }, [override('max_staff_accounts', null)], NOW));
    assert.deepEqual([lifted.max_staff_accounts.value, lifted.max_staff_accounts.source], [null, 'override']);
    const imposed = byKey(resolveEntitlements({ max_staff_accounts: null }, [override('max_staff_accounts', 2)], NOW));
    assert.equal(imposed.max_staff_accounts.value, 2);
  });

  it('ignores unknown keys and values of the wrong kind in stored data', () => {
    const rows = byKey(resolveEntitlements({ payroll: 'yes', max_service_zones: -1, unknown_key: true } as never, [override('payroll', 5 as never)], NOW));
    assert.deepEqual([rows.payroll.value, rows.payroll.source], [true, 'default']);
    assert.deepEqual([rows.max_service_zones.value, rows.max_service_zones.source], [null, 'default']);
    assert.equal(Object.keys(rows).length, ENTITLEMENT_KEYS.length);
  });

  it('returns defaults for a tenant without a plan', () => {
    for (const row of resolveEntitlements(null, [], NOW)) assert.equal(row.source, 'default');
  });
});

describe('entitlementChecker', () => {
  const check = entitlementChecker(resolveEntitlements({ max_active_couriers: 2, max_service_zones: 0, payroll_export: false }, [], NOW));
  it('answers features and limits', () => {
    assert.equal(check.has('payroll'), true);
    assert.equal(check.has('payroll_export'), false);
    assert.equal(check.limit('max_active_couriers'), 2);
    assert.equal(check.limit('max_staff_accounts'), null);
  });
  it('allows one more only below the limit', () => {
    assert.equal(check.allows('max_active_couriers', 1), true);
    assert.equal(check.allows('max_active_couriers', 2), false);
    assert.equal(check.allows('max_service_zones', 0), false);
    assert.equal(check.allows('max_staff_accounts', 10_000), true);
  });
});

describe('parsing', () => {
  it('checks override values against the key kind', () => {
    assert.deepEqual(parseOverrideValue('payroll', false), { ok: true, value: false });
    assert.deepEqual(parseOverrideValue('max_service_zones', null), { ok: true, value: null });
    assert.deepEqual(parseOverrideValue('max_service_zones', 12), { ok: true, value: 12 });
    for (const bad of [1.5, -1, '3', true]) assert.equal(parseOverrideValue('max_service_zones', bad).ok, false, String(bad));
    for (const bad of [1, 'true', null]) assert.equal(parseOverrideValue('payroll', bad).ok, false, String(bad));
  });

  it('accepts a plan map of known keys only', () => {
    assert.deepEqual(parseEntitlementValues({ payroll: true, max_active_couriers: 50 }), { ok: true, value: { payroll: true, max_active_couriers: 50 } });
    const unknown = parseEntitlementValues({ teleport: true });
    assert.equal(unknown.ok === false && unknown.error.field, 'entitlements.teleport');
    assert.equal(parseEntitlementValues([]).ok, false);
    assert.equal(parseEntitlementValues(null).ok, false);
  });
});
