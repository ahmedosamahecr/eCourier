import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ADMIN_SESSION_TTL_SECONDS,
  SUPPORT_SESSION_TTL_SECONDS,
  adminTokenSubject,
  createAdminToken,
  createPortalToken,
  createStaffToken,
  createSupportToken,
  supportTokenClaims,
  verifyAdminToken,
  verifyPortalToken,
  verifyStaffToken,
  verifySupportToken,
} from '../signing.ts';

const HASH = 'scrypt$32768$salt$hash';
const OTHER_HASH = 'scrypt$32768$other$hash';
const NOW = Date.UTC(2026, 0, 1);

describe('operator session tokens', () => {
  it('verify for the same operator and password hash only, until they expire', () => {
    const token = createAdminToken('op-1', HASH, NOW);
    assert.equal(adminTokenSubject(token), 'op-1');
    assert.equal(verifyAdminToken(token, 'op-1', HASH, NOW + 1000), true);
    assert.equal(verifyAdminToken(token, 'op-2', HASH, NOW + 1000), false);
    assert.equal(verifyAdminToken(token, 'op-1', OTHER_HASH, NOW + 1000), false, 'password change signs out');
    assert.equal(verifyAdminToken(token, 'op-1', HASH, NOW + ADMIN_SESSION_TTL_SECONDS * 1000 + 1000), false);
  });

  it('are never interchangeable with staff or portal tokens', () => {
    const admin = createAdminToken('x-1', HASH, NOW);
    assert.equal(verifyStaffToken(admin, 'x-1', HASH, NOW), false);
    assert.equal(verifyPortalToken(admin, 'x-1', HASH, NOW), false);
    assert.equal(verifyAdminToken(createStaffToken('x-1', HASH, NOW), 'x-1', HASH, NOW), false);
    assert.equal(verifyAdminToken(createPortalToken('x-1', HASH, NOW), 'x-1', HASH, NOW), false);
  });
});

describe('support session tokens', () => {
  it('are bound to one operator, one tenant and the operator password hash', () => {
    const token = createSupportToken('op-1', 'v-001', HASH, NOW);
    assert.deepEqual(supportTokenClaims(token), { adminId: 'op-1', vendorId: 'v-001', exp: Math.floor(NOW / 1000) + SUPPORT_SESSION_TTL_SECONDS });
    assert.equal(verifySupportToken(token, 'op-1', 'v-001', HASH, NOW + 1000), true);
    assert.equal(verifySupportToken(token, 'op-1', 'v-002', HASH, NOW + 1000), false, 'another tenant');
    assert.equal(verifySupportToken(token, 'op-2', 'v-001', HASH, NOW + 1000), false, 'another operator');
    assert.equal(verifySupportToken(token, 'op-1', 'v-001', OTHER_HASH, NOW + 1000), false, 'password changed');
    assert.equal(verifySupportToken(token, 'op-1', 'v-001', HASH, NOW + SUPPORT_SESSION_TTL_SECONDS * 1000 + 1000), false, 'expired');
  });

  it('refuse tampering and other token kinds', () => {
    const token = createSupportToken('op-1', 'v-001', HASH, NOW);
    const [a, v, exp, sig] = token.split('.');
    assert.equal(verifySupportToken(`${a}.v-002.${exp}.${sig}`, 'op-1', 'v-002', HASH, NOW), false);
    assert.equal(verifySupportToken(`${a}.${v}.${Number(exp) + 600}.${sig}`, 'op-1', 'v-001', HASH, NOW), false);
    assert.equal(supportTokenClaims(createAdminToken('op-1', HASH, NOW)), null);
    assert.equal(verifyAdminToken(token, 'op-1', HASH, NOW), false);
    assert.equal(supportTokenClaims('bad'), null);
    assert.equal(supportTokenClaims(undefined), null);
  });
});
