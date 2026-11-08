import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { findPublicPage } from '@/lib/site/operations';
import { getPublishedContent, pageMetadata, renderContextFor } from '@/lib/site/public';
import { SitePageView } from '@/components/site/sections';

export const dynamic = 'force-dynamic';

type Props = { params: { slug: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const content = await getPublishedContent();
  const page = params.slug ? findPublicPage(content, params.slug) : null;
  return page ? pageMetadata(content, page) : {};
}

/** Every inner page of the website (/features, /pricing, custom pages), from the published content. */
export default async function SitePage({ params }: Props) {
  const content = await getPublishedContent();
  const page = params.slug ? findPublicPage(content, params.slug) : null;
  if (!page) notFound();
  const ctx = await renderContextFor(content, page, { preview: false, basePath: '' });
  return <SitePageView page={page} ctx={ctx} />;
}
