import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { adminPasswordProblem, readNewOperator, readOperatorPatch, readReason } from '../rules.ts';

describe('reasons', () => {
  it('accept 5 to 300 characters after trimming and collapsing spaces', () => {
    const read = readReason('  طلب   العميل  ');
    assert.deepEqual(read, { ok: true, value: 'طلب العميل' });
    assert.equal(readReason('abc').ok, false);
    assert.equal(readReason('x'.repeat(301)).ok, false);
    assert.equal(readReason(undefined).ok, false);
    assert.equal(readReason(42).ok, false);
  });
});

describe('operator passwords', () => {
  it('need 12+ characters with letters and digits', () => {
    assert.notEqual(adminPasswordProblem('abc123'), null);
    assert.notEqual(adminPasswordProblem('abcdefghijklm'), null);
    assert.notEqual(adminPasswordProblem('1234567890123'), null);
    assert.equal(adminPasswordProblem('platform-ops-2026'), null);
  });
});

describe('operator input', () => {
  it('normalizes a new operator and requires a known role', () => {
    const read = readNewOperator({ name: '  سارة   علي ', email: ' Sara@Ecourier.App ', role: 'support' });
    assert.deepEqual(read, { ok: true, value: { name: 'سارة علي', email: 'sara@ecourier.app', role: 'support' } });
    const noRole = readNewOperator({ name: 'سارة علي', email: 'sara@ecourier.app' });
    assert.equal(noRole.ok === false && noRole.error.field, 'role');
    const staffRole = readNewOperator({ name: 'سارة علي', email: 'sara@ecourier.app', role: 'supervisor_full' });
    assert.equal(staffRole.ok === false && staffRole.error.field, 'role');
    const badEmail = readNewOperator({ name: 'سارة علي', email: 'not-an-email', role: 'support' });
    assert.equal(badEmail.ok === false && badEmail.error.field, 'email');
  });

  it('requires a reason only when access changes', () => {
    assert.deepEqual(readOperatorPatch({ name: 'اسم جديد' }), { ok: true, value: { patch: { name: 'اسم جديد' }, reason: null } });
    const noReason = readOperatorPatch({ role: 'support' });
    assert.equal(noReason.ok === false && noReason.error.field, 'reason');
    assert.deepEqual(readOperatorPatch({ is_active: false, reason: 'ترك العمل' }), { ok: true, value: { patch: { is_active: false }, reason: 'ترك العمل' } });
    assert.equal(readOperatorPatch({}).ok, false);
    assert.equal(readOperatorPatch({ is_active: 'no', reason: 'ترك العمل' }).ok, false);
  });
});
