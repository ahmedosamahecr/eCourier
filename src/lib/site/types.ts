/**
 * The platform website's content model (.kiro/specs/platform-website-cms/design.md §2). Pure types
 * and constants, no imports, so the browser, the server and node --test share one copy.
 */

export const SECTION_TYPES = [
  'hero',
  'page_header',
  'logos',
  'features',
  'steps',
  'showcase',
  'stats',
  'pricing',
  'testimonials',
  'faq',
  'cta',
  'contact',
  'rich_text',
  'image_text',
] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

export function isSectionType(value: unknown): value is SectionType {
  return typeof value === 'string' && (SECTION_TYPES as readonly string[]).includes(value);
}

/** An uploaded image (served by GET /api/site/media/[id]) and its alt text; no image = null id. */
export interface SiteImage {
  media_id: string | null;
  alt: string;
}

/** A button or a link: both empty means "not shown". */
export interface SiteLink {
  label: string;
  href: string;
}

/** Validated field values, keyed by the schema's field keys. */
export type FieldRecord = Record<string, unknown>;

export interface SiteSection {
  id: string;
  type: SectionType;
  visible: boolean;
  data: FieldRecord;
}

/** home: "/" (never hidden or deleted). builtin: fixed slug, can be hidden. custom: created in the editor. */
export type PageKind = 'home' | 'builtin' | 'custom';

export interface SitePage {
  id: string;
  /** '' for the home page; otherwise the path segment, as in /pricing. */
  slug: string;
  kind: PageKind;
  title: string;
  /** Label in the header menu; the title when empty. */
  nav_label: string;
  show_in_nav: boolean;
  visible: boolean;
  seo_title: string;
  seo_description: string;
  sections: SiteSection[];
}

export interface SiteContent {
  settings: FieldRecord;
  pages: SitePage[];
}

export interface SiteVersion {
  id: string;
  content: SiteContent;
  note: string | null;
  published_at: string;
  /** Operator label (email) or "system". */
  published_by: string;
}

export interface SiteDocument {
  draft: SiteContent;
  draft_revision: number;
  draft_updated_at: string;
  draft_updated_by: string | null;
  published: SiteContent;
  published_at: string;
  published_by: string;
  /** Newest first; capped at MAX_SITE_VERSIONS. */
  versions: SiteVersion[];
}

export const MAX_SITE_VERSIONS = 20;
export const MAX_SECTIONS_PER_PAGE = 30;
export const MAX_PAGES = 30;

export const LEAD_STATUSES = ['new', 'contacted', 'closed'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export interface SiteLead {
  id: string;
  name: string;
  company: string;
  /** Local Egyptian mobile, 01XXXXXXXXX. */
  phone: string;
  email: string | null;
  /** Free text such as "50" or "100-200". */
  fleet_size: string | null;
  message: string | null;
  /** The page the form was sent from, e.g. "/contact". */
  page: string;
  status: LeadStatus;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
}
