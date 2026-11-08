import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { findPublicPage } from '@/lib/site/operations';
import { getPublishedContent, pageMetadata, renderContextFor } from '@/lib/site/public';
import { SitePageView } from '@/components/site/sections';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const content = await getPublishedContent();
  const page = findPublicPage(content, '');
  return page ? pageMetadata(content, page) : {};
}

/** The website's home page, rendered from the published content. */
export default async function HomePage() {
  const content = await getPublishedContent();
  const page = findPublicPage(content, '');
  if (!page) notFound();
  const ctx = await renderContextFor(content, page, { preview: false, basePath: '' });
  return <SitePageView page={page} ctx={ctx} />;
}
