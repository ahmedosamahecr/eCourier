import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ALL_PERMISSIONS,
  ROLE_META,
  ROLE_PERMISSIONS,
  SUPERVISOR_ROLES,
  can,
  hasPermission,
  isSupervisorRole,
  permissionsOf,
  type Permission,
  type SupervisorRole,
} from '../permissions.ts';

/** The matrix from design.md §2.3, cell by cell. A change here must be a deliberate product decision. */
const MATRIX: Record<Permission, Record<SupervisorRole, boolean>> = {
  'dashboard.view':       { accounts: true,  activations: true,  recruiter: true,  supervisor_full: true },
  'applicants.manage':    { accounts: false, activations: true,  recruiter: true,  supervisor_full: true },
  'applicants.documents': { accounts: false, activations: true,  recruiter: true,  supervisor_full: true },
  'applicants.decide':    { accounts: false, activations: true,  recruiter: false, supervisor_full: true },
  'payroll.read':         { accounts: true,  activations: false, recruiter: false, supervisor_full: true },
  'payroll.write':        { accounts: true,  activations: false, recruiter: false, supervisor_full: true },
  'services.manage':      { accounts: true,  activations: false, recruiter: false, supervisor_full: true },
  'vendor.settings':      { accounts: false, activations: false, recruiter: false, supervisor_full: true },
  'team.manage':          { accounts: false, activations: false, recruiter: false, supervisor_full: true },
};

describe('role → permission matrix', () => {
  it('matches the documented matrix for every role and permission', () => {
    for (const permission of ALL_PERMISSIONS) {
      for (const role of SUPERVISOR_ROLES) {
        assert.equal(can(role, permission), MATRIX[permission][role], `${role} / ${permission}`);
      }
    }
  });

  it('lists every permission exactly once and gives supervisor_full all of them', () => {
    assert.equal(new Set(ALL_PERMISSIONS).size, ALL_PERMISSIONS.length);
    assert.equal(Object.keys(MATRIX).length, ALL_PERMISSIONS.length);
    assert.deepEqual([...permissionsOf('supervisor_full')].sort(), [...ALL_PERMISSIONS].sort());
  });

  it('only grants permissions that exist', () => {
    for (const role of SUPERVISOR_ROLES) {
      for (const permission of ROLE_PERMISSIONS[role]) assert.ok(ALL_PERMISSIONS.includes(permission), `${role} grants unknown ${permission}`);
    }
  });

  it('keeps accounts away from applicant data and non-owners away from the team', () => {
    assert.equal(can('accounts', 'applicants.manage'), false);
    assert.equal(can('accounts', 'applicants.documents'), false);
    for (const role of SUPERVISOR_ROLES) if (role !== 'supervisor_full') assert.equal(can(role, 'team.manage'), false, role);
  });
});

describe('helpers', () => {
  it('recognizes the four roles and nothing else', () => {
    for (const role of SUPERVISOR_ROLES) assert.equal(isSupervisorRole(role), true);
    assert.equal(isSupervisorRole('admin'), false);
    assert.equal(isSupervisorRole(''), false);
    assert.equal(isSupervisorRole(null), false);
    assert.equal(SUPERVISOR_ROLES.length, 4);
  });

  it('hasPermission works on arrays (serialized sessions) and sets', () => {
    const list = ROLE_PERMISSIONS.recruiter;
    assert.equal(hasPermission(list, 'applicants.manage'), true);
    assert.equal(hasPermission(list, 'payroll.read'), false);
    assert.equal(hasPermission(permissionsOf('accounts'), 'payroll.write'), true);
    assert.equal(hasPermission(permissionsOf('accounts'), 'applicants.decide'), false);
  });

  it('has an Arabic label and description for every role', () => {
    for (const role of SUPERVISOR_ROLES) {
      assert.ok(ROLE_META[role].label.length > 0);
      assert.ok(ROLE_META[role].description.length > 0);
    }
  });
});
