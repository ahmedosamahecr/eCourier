import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { selectSitePatternOwner } from '../presentation.ts';
import type { SectionType, SitePage, SiteSection } from '../types.ts';

function section(id: string, type: SectionType, data: Record<string, unknown> = {}, visible = true): SiteSection {
  return { id, type, data, visible };
}

function page(sections: SiteSection[]): Pick<SitePage, 'sections'> {
  return { sections };
}

describe('CMS page pattern ownership', () => {
  it('gives the first visible hero the only route pattern', () => {
    const owner = selectSitePatternOwner(page([
      section('hidden-header', 'page_header', {}, false),
      section('hero', 'hero'),
      section('second-hero', 'hero'),
      section('cta', 'cta'),
      section('showcase', 'showcase', { items: [{ image: { media_id: null, alt: '' } }] }),
    ]));
    assert.deepEqual(owner, { sectionId: 'hero', slot: 'section', name: 'route' });
  });

  it('uses one CTA only when no hero or page header is visible', () => {
    const owner = selectSitePatternOwner(page([
      section('hidden-hero', 'hero', {}, false),
      section('first-cta', 'cta'),
      section('second-cta', 'cta'),
    ]));
    assert.deepEqual(owner, { sectionId: 'first-cta', slot: 'section', name: 'chevron' });
  });

  it('uses the first missing image only when no higher-priority owner exists', () => {
    const owner = selectSitePatternOwner(page([
      section('complete-showcase', 'showcase', {
        items: [{ image: { media_id: 'm-present', alt: '' } }],
      }),
      section('missing-showcase', 'showcase', {
        items: [
          { image: { media_id: 'm-present', alt: '' } },
          { image: { media_id: null, alt: '' } },
          { image: { media_id: null, alt: '' } },
        ],
      }),
      section('image-text', 'image_text', { image: { media_id: null, alt: '' } }),
    ]));
    assert.deepEqual(owner, { sectionId: 'missing-showcase', slot: 'image:1', name: 'grid' });
  });

  it('supports a missing image-text owner and no-owner pages', () => {
    assert.deepEqual(
      selectSitePatternOwner(page([section('image-text', 'image_text', { image: { media_id: null, alt: '' } })])),
      { sectionId: 'image-text', slot: 'image', name: 'grid' }
    );
    assert.equal(
      selectSitePatternOwner(page([
        section('features', 'features'),
        section('complete-image', 'image_text', { image: { media_id: 'm-present', alt: '' } }),
      ])),
      null
    );
  });
});
