import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Vendor } from '@/types';
import { tenantCanOperate } from '../tenant-access.ts';

const NOW = Date.UTC(2026, 0, 15);
const vendor = (subscription_status: Vendor['subscription_status'], trial: number, paid: number | null = null): Vendor =>
  ({
    subscription_status,
    trial_ends_at: new Date(NOW + trial).toISOString(),
    subscription_ends_at: paid === null ? null : new Date(NOW + paid).toISOString(),
  }) as Vendor;

describe('tenant operational access', () => {
  it('allows a live trial and a live paid subscription', () => {
    assert.equal(tenantCanOperate(vendor('trial', 1), NOW), true);
    assert.equal(tenantCanOperate(vendor('active', -1, 1), NOW), true);
  });

  it('blocks suspension, explicit expiry and stale end dates', () => {
    assert.equal(tenantCanOperate(vendor('suspended', 1), NOW), false);
    assert.equal(tenantCanOperate(vendor('expired', 1), NOW), false);
    assert.equal(tenantCanOperate(vendor('trial', 0), NOW), false);
    assert.equal(tenantCanOperate(vendor('active', -1, 0), NOW), false);
  });
});
