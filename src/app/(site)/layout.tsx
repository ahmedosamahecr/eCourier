import type { ReactNode } from 'react';
import { getPublishedContent, renderContextFor } from '@/lib/site/public';
import { SiteFrame } from '@/components/site/SiteFrame';

// Published content can change at any moment (the editor's "publish"), so render per request.
export const dynamic = 'force-dynamic';

/** The public website's frame: announcement bar, header and footer from the published settings. */
export default async function SiteLayout({ children }: { children: ReactNode }) {
  const content = await getPublishedContent();
  const ctx = await renderContextFor(content, null, { preview: false, basePath: '' });
  return (
    <SiteFrame content={content} ctx={ctx}>
      {children}
    </SiteFrame>
  );
}
