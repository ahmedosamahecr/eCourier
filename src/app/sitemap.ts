import type { MetadataRoute } from 'next';
import { getPublishedContent } from '@/lib/site/public';
import { publicSiteOrigin } from '@/lib/site/origin';
import { pagePath } from '@/lib/site/operations';

export const dynamic = 'force-dynamic';

/** The website's visible pages; the app's own surfaces stay out. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const content = await getPublishedContent();
  return content.pages.filter((page) => page.visible).map((page) => ({ url: `${publicSiteOrigin()}${pagePath(page)}`, changeFrequency: 'weekly', priority: page.kind === 'home' ? 1 : 0.7 }));
}
