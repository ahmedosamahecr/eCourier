import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  generateInitialPassword,
  hashPassword,
  normalizeUsername,
  portalPasswordError,
  suggestUsername,
  usernameError,
  verifyPassword,
} from '../password.ts';

describe('passwords', () => {
  it('hashes with a fresh salt and verifies', () => {
    const a = hashPassword('Correct-horse7');
    const b = hashPassword('Correct-horse7');
    assert.notEqual(a, b);
    assert.match(a, /^scrypt\$32768\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
    assert.equal(verifyPassword('Correct-horse7', a), true);
    assert.equal(verifyPassword('Correct-horse7', b), true);
    assert.equal(verifyPassword('correct-horse7', a), false);
    assert.equal(verifyPassword('', a), false);
  });

  it('treats malformed stored values as a mismatch', () => {
    assert.equal(verifyPassword('x', null), false);
    assert.equal(verifyPassword('x', ''), false);
    assert.equal(verifyPassword('x', '1234'), false);
    assert.equal(verifyPassword('x', 'scrypt$7$abc$def'), false);
    assert.equal(verifyPassword('x', 'scrypt$32768$$'), false);
  });

  it('generates readable one-time passwords', () => {
    for (let i = 0; i < 50; i += 1) {
      const password = generateInitialPassword();
      assert.equal(password.length, 10);
      assert.doesNotMatch(password, /[0OlI1]/);
      assert.match(password, /[a-zA-Z]/);
      assert.match(password, /\d/);
      assert.equal(portalPasswordError(password), null);
    }
  });

  it('checks chosen passwords', () => {
    assert.notEqual(portalPasswordError('short1'), null);
    assert.notEqual(portalPasswordError('onlyletters'), null);
    assert.notEqual(portalPasswordError('12345678'), null);
    assert.equal(portalPasswordError('letters12'), null);
  });

  it('normalizes and checks usernames', () => {
    assert.equal(normalizeUsername('  Amz1014 '), 'amz1014');
    assert.equal(usernameError('amz1014'), null);
    assert.equal(usernameError('a.b_c9'), null);
    assert.notEqual(usernameError('abc'), null);
    assert.notEqual(usernameError('.abc'), null);
    assert.notEqual(usernameError('محمد'), null);
    assert.notEqual(usernameError(''), null);
    assert.equal(suggestUsername('#AMZ-1014'), 'amz1014');
  });
});
