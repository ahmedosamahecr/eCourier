/**
 * Typed reads of validated section data for the renderers. Stored content always matches its
 * schema, but renderers stay defensive so an older document can never crash a public page. Pure.
 */
import type { FieldRecord, SiteImage, SiteLink } from './types.ts';

export const str = (data: FieldRecord, key: string): string => (typeof data[key] === 'string' ? (data[key] as string) : '');
export const bool = (data: FieldRecord, key: string): boolean => data[key] === true;

export function linkOf(data: FieldRecord, key: string): SiteLink {
  const value = data[key] as Partial<SiteLink> | undefined;
  return { label: typeof value?.label === 'string' ? value.label : '', href: typeof value?.href === 'string' ? value.href : '' };
}

export const hasLink = (link: SiteLink) => Boolean(link.label && link.href);

export function imageOf(data: FieldRecord, key: string): SiteImage {
  const value = data[key] as Partial<SiteImage> | undefined;
  return { media_id: typeof value?.media_id === 'string' ? value.media_id : null, alt: typeof value?.alt === 'string' ? value.alt : '' };
}

export function listOf(data: FieldRecord, key: string): FieldRecord[] {
  const value = data[key];
  return Array.isArray(value) ? value.filter((item): item is FieldRecord => typeof item === 'object' && item !== null) : [];
}

export function mediaSrc(image: SiteImage): string | null {
  return image.media_id ? `/api/site/media/${image.media_id}` : null;
}
