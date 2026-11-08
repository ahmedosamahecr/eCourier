import { getPlans } from '@/lib/repository';
import { requireAdminPage } from '@/lib/platform/session';
import { readLeads, readSiteDocument } from '@/lib/site/store';
import { editorState } from '@/lib/site/http';
import { PageHeader } from '@/components/ui/Primitives';
import { AdminForbidden } from '@/components/admin/AdminForbidden';
import { SiteEditor } from '@/components/admin/site/SiteEditor';

export const metadata = { title: 'الموقع | إدارة المنصة' };
export const dynamic = 'force-dynamic';

/** The website editor (platform-website-cms). Support reads it; site.manage edits and publishes. */
export default async function WebsitePage() {
  const session = await requireAdminPage('/admin/website');
  if (!session.permissions.has('platform.view')) return <AdminForbidden />;
  const [document, plans, leads] = await Promise.all([readSiteDocument(), getPlans(), readLeads()]);
  const canEdit = session.permissions.has('site.manage');
  return (
    <>
      <PageHeader
        title="الموقع"
        description={canEdit ? 'كل محتوى موقع المنصة: الصفحات، السكاشن، الصور، والإعدادات. التعديلات تُحفظ في مسودة ولا تظهر للزوار إلا بعد النشر.' : 'عرض محتوى الموقع ومسودته. التعديل والنشر لمدير المنصة.'}
      />
      <SiteEditor
        initial={editorState(document)}
        plans={plans.filter((p) => !p.is_archived).map((p) => ({ code: p.code, name: p.name }))}
        canEdit={canEdit}
        newLeads={leads.filter((lead) => lead.status === 'new').length}
      />
    </>
  );
}
