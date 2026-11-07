import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ALL_PLATFORM_PERMISSIONS,
  PLATFORM_ROLE_META,
  PLATFORM_ROLES,
  hasPlatformPermission,
  isPlatformRole,
  platformCan,
  platformPermissionsOf,
} from '../permissions.ts';

describe('platform role → permission matrix', () => {
  it('gives super_admin every permission', () => {
    for (const permission of ALL_PLATFORM_PERMISSIONS) assert.equal(platformCan('super_admin', permission), true, permission);
  });

  it('limits support to viewing and read-only support sessions', () => {
    const allowed = new Set(['platform.view', 'tenants.impersonate']);
    for (const permission of ALL_PLATFORM_PERMISSIONS) {
      assert.equal(platformCan('support', permission), allowed.has(permission), permission);
    }
  });

  it('keeps billing, plans, entitlements and operators away from support (brief Req 1)', () => {
    for (const permission of ['billing.manage', 'catalog.manage', 'entitlements.manage', 'operators.manage'] as const) {
      assert.equal(platformCan('support', permission), false, permission);
    }
  });

  it('lists every permission once', () => {
    assert.equal(new Set(ALL_PLATFORM_PERMISSIONS).size, ALL_PLATFORM_PERMISSIONS.length);
    assert.deepEqual([...platformPermissionsOf('super_admin')].sort(), [...ALL_PLATFORM_PERMISSIONS].sort());
  });
});

describe('platform permission helpers', () => {
  it('recognizes the two roles and nothing else, including tenant staff roles', () => {
    for (const role of PLATFORM_ROLES) assert.equal(isPlatformRole(role), true);
    for (const other of ['supervisor_full', 'admin', '', null, 3]) assert.equal(isPlatformRole(other), false, String(other));
  });

  it('checks arrays (serialized sessions) and sets alike', () => {
    assert.equal(hasPlatformPermission(['platform.view'], 'platform.view'), true);
    assert.equal(hasPlatformPermission(['platform.view'], 'billing.manage'), false);
    assert.equal(hasPlatformPermission(platformPermissionsOf('support'), 'tenants.impersonate'), true);
  });

  it('has an Arabic label and description for every role', () => {
    for (const role of PLATFORM_ROLES) {
      assert.ok(PLATFORM_ROLE_META[role].label.length > 0);
      assert.ok(PLATFORM_ROLE_META[role].description.length > 0);
    }
  });
});
