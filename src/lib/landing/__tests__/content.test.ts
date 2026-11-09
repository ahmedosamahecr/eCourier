import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_LANDING_CONTENT } from '../defaults.ts';
import { companyText, navLinksFor, parseLandingContent, resolveLandingContent } from '../content.ts';

const clone = () => structuredClone(DEFAULT_LANDING_CONTENT);

describe('tenant landing content', () => {
  it('accepts and normalizes the characterized defaults', () => {
    const parsed = parseLandingContent(clone());
    assert.equal(parsed.ok, true);
    if (parsed.ok) assert.deepEqual(parsed.value, DEFAULT_LANDING_CONTENT);
  });

  it('falls back to defaults for absent or invalid stored content', () => {
    assert.deepEqual(resolveLandingContent(null), DEFAULT_LANDING_CONTENT);
    assert.deepEqual(resolveLandingContent({ hero: {} }), DEFAULT_LANDING_CONTENT);
  });

  it('requires the application section and rejects duplicate or unknown sections', () => {
    const missing = clone();
    missing.sections_order = ['why'];
    assert.equal(parseLandingContent(missing).ok, false);
    const duplicate = clone();
    duplicate.sections_order = ['apply', 'faq', 'faq'];
    assert.equal(parseLandingContent(duplicate).ok, false);
    const unknown = clone();
    unknown.sections_order = ['apply', 'custom:missing'];
    assert.equal(parseLandingContent(unknown).ok, false);
  });

  it('checks icons, list limits and custom ids', () => {
    const icon = clone();
    icon.why_join_us.items[0].icon = 'unknown' as never;
    assert.equal(parseLandingContent(icon).ok, false);
    const custom = clone();
    custom.custom_sections = [{ id: 'Bad ID', title: 'x', description: 'x', items: [] }];
    custom.sections_order.push('custom:Bad ID');
    assert.equal(parseLandingContent(custom).ok, false);
  });

  it('replaces the company placeholder and derives visible navigation only', () => {
    assert.equal(companyText('انضم إلى {company}', 'شركة س'), 'انضم إلى شركة س');
    const content = clone();
    content.sections_order = ['calculator', 'apply'];
    assert.deepEqual(navLinksFor(content), [
      { href: '#calculator', label: 'حاسبة الدخل' },
      { href: '#apply', label: 'التقديم' },
    ]);
  });
});
