/**
 * What every website renderer receives, and how its links resolve. In the operator preview
 * (design.md D8) links to the website's own pages stay inside the preview; links to the app
 * (/dashboard, /v/...) and to other sites are left alone. Pure, shared by server and client.
 */
import type { ApplicantStatus } from '@/types';
import type { FieldRecord } from './types.ts';

export interface PublicPlan {
  code: string;
  name: string;
  description: string;
  monthly_piasters: number;
  annual_piasters: number;
  savings_percent: number;
  trial_days: number;
  entitlements: { label: string; value: string; included: boolean }[];
}

export interface LiveData {
  stats: { vendors: number; applicants: number; activated: number };
  companyName: string;
  preview: { status: ApplicantStatus; total: number; names: string[] }[];
}

export interface SiteRenderContext {
  /** '' on the public website; the preview route's path in the operator preview. */
  basePath: string;
  /** Slugs of the website's own pages, to keep their links inside the preview. */
  pageSlugs: string[];
  /** The current page's path ("/" or "/pricing"), for the contact form's record. */
  pagePath: string;
  settings: FieldRecord;
  plans: PublicPlan[];
  live: LiveData;
  preview: boolean;
}

export const PREVIEW_BASE_PATH = '/admin/website/preview';

export function resolveSiteHref(href: string, ctx: Pick<SiteRenderContext, 'basePath' | 'pageSlugs'>): string {
  if (!ctx.basePath || !href.startsWith('/')) return href;
  const cut = href.search(/[?#]/);
  const path = cut < 0 ? href : href.slice(0, cut);
  const suffix = cut < 0 ? '' : href.slice(cut);
  if (path === '/') return `${ctx.basePath}${suffix}`;
  const slug = path.slice(1);
  return ctx.pageSlugs.includes(slug) ? `${ctx.basePath}/${slug}${suffix}` : href;
}
