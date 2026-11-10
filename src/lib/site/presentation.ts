import type { SitePage, SiteSection } from './types.ts';

export type SitePatternSlot = 'section' | 'image' | `image:${number}`;
export type SitePatternName = 'route' | 'chevron' | 'grid';

export interface SitePatternOwner {
  sectionId: string;
  slot: SitePatternSlot;
  name: SitePatternName;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasImage(value: unknown): boolean {
  return isRecord(value) && typeof value.media_id === 'string' && value.media_id.length > 0;
}

/** Selects at most one decorative pattern owner for a rendered CMS page. */
export function selectSitePatternOwner(page: Pick<SitePage, 'sections'>): SitePatternOwner | null {
  const visible = page.sections.filter((section) => section.visible);
  const hero = visible.find((section) => section.type === 'hero' || section.type === 'page_header');
  if (hero) return { sectionId: hero.id, slot: 'section', name: 'route' };

  const cta = visible.find((section) => section.type === 'cta');
  if (cta) return { sectionId: cta.id, slot: 'section', name: 'chevron' };

  for (const section of visible) {
    const owner = missingImageOwner(section);
    if (owner) return owner;
  }
  return null;
}

function missingImageOwner(section: SiteSection): SitePatternOwner | null {
  if (section.type === 'image_text') {
    return hasImage(section.data.image)
      ? null
      : { sectionId: section.id, slot: 'image', name: 'grid' };
  }
  if (section.type !== 'showcase' || !Array.isArray(section.data.items)) return null;

  const index = section.data.items.findIndex((item) => !isRecord(item) || !hasImage(item.image));
  return index < 0
    ? null
    : { sectionId: section.id, slot: `image:${index}`, name: 'grid' };
}
