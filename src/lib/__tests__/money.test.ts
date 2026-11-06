import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatPiasters, formatPiastersFigure, parseEgpToPiasters, piastersToInput } from '../money.ts';

describe('money', () => {
  it('formats piasters as pounds with grouping', () => {
    assert.equal(formatPiasters(464_800), '4,648 ج.م');
    assert.equal(formatPiasters(464_850), '4,648.50 ج.م');
    assert.equal(formatPiasters(5), '0.05 ج.م');
    assert.equal(formatPiasters(-5_000), '-50 ج.م');
    assert.equal(formatPiastersFigure(0), '0');
  });

  it('parses typed pounds without floating point', () => {
    assert.equal(parseEgpToPiasters('50'), 5_000);
    assert.equal(parseEgpToPiasters('50.5'), 5_050);
    assert.equal(parseEgpToPiasters('1,250.75'), 125_075);
    assert.equal(parseEgpToPiasters('٥٠'), 5_000);
    assert.equal(parseEgpToPiasters('0.1'), 10);
    assert.equal(parseEgpToPiasters(''), null);
    assert.equal(parseEgpToPiasters('-5'), null);
    assert.equal(parseEgpToPiasters('5.123'), null);
    assert.equal(parseEgpToPiasters('abc'), null);
    assert.equal(parseEgpToPiasters('20000', 1_000_000), null);
  });

  it('round-trips the editor text', () => {
    assert.equal(piastersToInput(5_000), '50');
    assert.equal(piastersToInput(5_050), '50.50');
    assert.equal(piastersToInput(0), '');
    assert.equal(parseEgpToPiasters(piastersToInput(123_456)), 123_456);
  });
});
