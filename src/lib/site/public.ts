/**
 * Server-side reads for the public website: the published content (or the draft for the operator
 * preview), the live plans for the pricing section, and the live numbers and pipeline preview the
 * hero can show. Cached per request. Server only.
 */
import { unstable_noStore as noStore } from 'next/cache';
import { getAllApplicants, getPlans, getVendors } from '@/lib/repository';
import { annualSavingsPercent } from '@/lib/platform/billing';
import { ENTITLEMENTS } from '@/lib/platform/entitlements';
import { planEntitlementValues } from '@/lib/platform/onboarding';
import type { ApplicantStatus } from '@/types';
import { BRAND_NAME } from '@/lib/constants';
import { withECourierTitle } from '@/lib/branding/presentation';
import { publicSiteOrigin } from './origin';
import { readSiteDocument } from './store';
import type { SiteContent, SitePage } from './types';
import type { LiveData, PublicPlan, SiteRenderContext } from './render';
import { pagePath } from './operations';
import { imageOf, mediaSrc, str } from './read';

const NO_LIVE: LiveData = { stats: { vendors: 0, applicants: 0, activated: 0 }, companyName: '', preview: [] };

/**
 * What a page's renderers need. Plans and live numbers are loaded only when a visible section
 * uses them. `page` is null for the shared frame (header and footer).
 */
export async function renderContextFor(content: SiteContent, page: SitePage | null, options: { preview: boolean; basePath: string }): Promise<SiteRenderContext> {
  const visible = page?.sections.filter((s) => s.visible) ?? [];
  const [plans, live] = await Promise.all([
    visible.some((s) => s.type === 'pricing') ? getPublicPlans() : Promise.resolve([]),
    visible.some((s) => s.type === 'hero') ? getLiveData() : Promise.resolve(NO_LIVE),
  ]);
  return {
    basePath: options.basePath,
    pageSlugs: content.pages.map((p) => p.slug).filter(Boolean),
    pagePath: page ? pagePath(page) : '/',
    settings: content.settings,
    plans,
    live,
    preview: options.preview,
  };
}

/** Title, description and share image of a public website page. */
export function pageMetadata(content: SiteContent, page: SitePage) {
  const authoredTitle = page.seo_title || (page.kind === 'home' ? str(content.settings, 'seo_title') || BRAND_NAME : page.title);
  const title = withECourierTitle(authoredTitle);
  const description = page.seo_description || str(content.settings, 'seo_description') || undefined;
  const share = mediaSrc(imageOf(content.settings, 'seo_image'));
  const image = share ? `${publicSiteOrigin()}${share}` : `${publicSiteOrigin()}/opengraph-image`;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `${publicSiteOrigin()}${pagePath(page)}` },
    openGraph: {
      title,
      description,
      siteName: BRAND_NAME,
      locale: 'ar_EG',
      type: 'website' as const,
      images: [image],
    },
    twitter: {
      card: 'summary_large_image' as const,
      title,
      description,
      images: [image],
    },
  };
}

export async function getPublishedContent(): Promise<SiteContent> {
  noStore();
  return (await readSiteDocument()).published;
}

export async function getDraftContent(): Promise<SiteContent> {
  noStore();
  return (await readSiteDocument()).draft;
}

/** Non-archived plans in catalogue order, with their entitlements resolved for display. */
export async function getPublicPlans(): Promise<PublicPlan[]> {
  noStore();
  const plans = (await getPlans()).filter((p) => !p.is_archived).sort((a, b) => a.sort_order - b.sort_order || a.monthly_price_piasters - b.monthly_price_piasters);
  return plans.map((plan) => {
    const values = planEntitlementValues(plan.entitlements);
    return {
      code: plan.code,
      name: plan.name,
      description: plan.description,
      monthly_piasters: plan.monthly_price_piasters,
      annual_piasters: plan.annual_price_piasters,
      savings_percent: annualSavingsPercent(plan),
      trial_days: plan.trial_days,
      entitlements: ENTITLEMENTS.map((def) => {
        const value = values[def.key];
        if (def.kind === 'feature') return { label: def.label, value: '', included: value === true };
        return { label: def.label, value: value === null ? 'بلا حد' : String(value), included: value !== 0 };
      }),
    };
  });
}

const PREVIEW_STAGES: ApplicantStatus[] = ['new', 'screening', 'activated'];

/** The numbers and the demo company's pipeline the hero shows when "live" is on. */
export async function getLiveData(): Promise<LiveData> {
  noStore();
  const [vendors, applicants] = await Promise.all([getVendors(), getAllApplicants()]);
  const demo = vendors[0];
  const own = applicants.filter((a) => a.vendor_id === demo?.id);
  return {
    stats: { vendors: vendors.length, applicants: applicants.length, activated: applicants.filter((a) => a.status === 'activated').length },
    companyName: demo?.company_name ?? '',
    preview: PREVIEW_STAGES.map((status) => {
      const inStage = own.filter((a) => a.status === status);
      return { status, total: inStage.length, names: inStage.slice(0, 3).map((a) => a.full_name) };
    }),
  };
}
