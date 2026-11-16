import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  APPLICANT_SESSION_TTL_SECONDS,
  STAFF_SESSION_TTL_SECONDS,
  applicantTokenSubject,
  createApplicantToken,
  createPortalToken,
  createStaffToken,
  staffTokenSubject,
  verifyApplicantToken,
  verifyPortalToken,
  verifyStaffToken,
} from '../signing.ts';

const HASH = 'scrypt$32768$salt$hash';
const NOW = Date.UTC(2026, 0, 1);

describe('staff session tokens', () => {
  it('verifies for the same supervisor and password hash only', () => {
    const token = createStaffToken('s-001', HASH, NOW);
    assert.equal(staffTokenSubject(token), 's-001');
    assert.equal(verifyStaffToken(token, 's-001', HASH, NOW + 1000), true);
    assert.equal(verifyStaffToken(token, 's-002', HASH, NOW + 1000), false);
    assert.equal(verifyStaffToken(token, 's-001', 'scrypt$32768$other$hash', NOW + 1000), false, 'password change signs out');
    assert.equal(verifyStaffToken(token, 's-001', null, NOW + 1000), false, 'account without a password');
  });

  it('expires after the TTL and rejects tampering', () => {
    const token = createStaffToken('s-001', HASH, NOW);
    assert.equal(verifyStaffToken(token, 's-001', HASH, NOW + STAFF_SESSION_TTL_SECONDS * 1000 + 1000), false);
    const [id, exp, sig] = token.split('.');
    assert.equal(verifyStaffToken(`${id}.${Number(exp) + 60}.${sig}`, 's-001', HASH, NOW), false);
    assert.equal(verifyStaffToken(`${id}.${exp}.${sig.slice(1)}x`, 's-001', HASH, NOW), false);
    assert.equal(verifyStaffToken(undefined, 's-001', HASH, NOW), false);
    assert.equal(verifyStaffToken('', 's-001', HASH, NOW), false);
    assert.equal(staffTokenSubject('not a token'), null);
  });

  it('is never interchangeable with a courier portal token', () => {
    const staff = createStaffToken('x-001', HASH, NOW);
    const portal = createPortalToken('x-001', HASH, NOW);
    assert.notEqual(staff, portal);
    assert.equal(verifyPortalToken(staff, 'x-001', HASH, NOW), false);
    assert.equal(verifyStaffToken(portal, 'x-001', HASH, NOW), false);
  });
});

describe('applicant tracking tokens', () => {
  it('verifies for the same applicant and password hash only', () => {
    const token = createApplicantToken('a-001', HASH, NOW);
    assert.equal(applicantTokenSubject(token), 'a-001');
    assert.equal(verifyApplicantToken(token, 'a-001', HASH, NOW + 1000), true);
    assert.equal(verifyApplicantToken(token, 'a-002', HASH, NOW + 1000), false);
    assert.equal(verifyApplicantToken(token, 'a-001', 'scrypt$32768$other$hash', NOW + 1000), false, 'password reset ends the session');
    assert.equal(verifyApplicantToken(token, 'a-001', null, NOW + 1000), false);
  });

  it('expires after two hours and is not interchangeable with a portal token', () => {
    const token = createApplicantToken('a-001', HASH, NOW);
    assert.equal(verifyApplicantToken(token, 'a-001', HASH, NOW + APPLICANT_SESSION_TTL_SECONDS * 1000 + 1000), false);
    const portal = createPortalToken('a-001', HASH, NOW);
    assert.equal(verifyApplicantToken(portal, 'a-001', HASH, NOW), false);
    assert.equal(verifyPortalToken(token, 'a-001', HASH, NOW), false);
    assert.equal(applicantTokenSubject('not a token'), null);
  });
});
