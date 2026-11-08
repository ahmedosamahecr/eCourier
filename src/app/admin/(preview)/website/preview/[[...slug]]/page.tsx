import { notFound } from 'next/navigation';
import { requireAdminPage } from '@/lib/platform/session';
import { getDraftContent, renderContextFor } from '@/lib/site/public';
import { PREVIEW_BASE_PATH } from '@/lib/site/render';
import { SiteFrame } from '@/components/site/SiteFrame';
import { SitePageView } from '@/components/site/sections';
import { AdminForbidden } from '@/components/admin/AdminForbidden';
import { PreviewBanner } from '@/components/admin/site/PreviewBanner';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'معاينة الموقع | إدارة المنصة', robots: { index: false, follow: false } };

/**
 * The draft, rendered with the public renderers (design.md D8). Operators only; hidden pages are
 * previewable too, and links to the website's own pages stay inside the preview.
 */
export default async function SitePreviewPage({ params }: { params: { slug?: string[] } }) {
  const parts = params.slug ?? [];
  const session = await requireAdminPage(`${PREVIEW_BASE_PATH}${parts.length > 0 ? `/${parts.join('/')}` : ''}`);
  if (!session.permissions.has('platform.view')) return <AdminForbidden />;
  if (parts.length > 1) notFound();
  const content = await getDraftContent();
  const page = content.pages.find((p) => p.slug === (parts[0] ?? '')) ?? null;
  if (!page) notFound();
  const ctx = await renderContextFor(content, page, { preview: true, basePath: PREVIEW_BASE_PATH });
  return (
    <>
      <PreviewBanner />
      <SiteFrame content={content} ctx={ctx}>
        <SitePageView page={page} ctx={ctx} />
      </SiteFrame>
    </>
  );
}
