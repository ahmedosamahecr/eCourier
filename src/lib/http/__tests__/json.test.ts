import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readJson } from '../request-guards.ts';

const post = (body: string) => new Request('https://app.example/api/x', { method: 'POST', body, headers: { 'content-type': 'application/json' } });

describe('readJson', () => {
  it('parses a JSON body', async () => {
    assert.deepEqual(await readJson(post('{"a":1}')), { a: 1 });
  });

  it('answers null for an empty, invalid or oversized body instead of throwing', async () => {
    assert.equal(await readJson(post('')), null);
    assert.equal(await readJson(post('not json')), null);
    assert.equal(await readJson(post(JSON.stringify({ a: 'x'.repeat(5000) })), 1024), null);
  });
});
