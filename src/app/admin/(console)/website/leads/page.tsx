import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { requireAdminPage } from '@/lib/platform/session';
import { readLeads } from '@/lib/site/store';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/Primitives';
import { AdminForbidden } from '@/components/admin/AdminForbidden';
import { LeadsTable } from '@/components/admin/site/LeadsTable';

export const metadata = { title: 'طلبات التواصل | إدارة المنصة' };
export const dynamic = 'force-dynamic';

export default async function LeadsPage() {
  const session = await requireAdminPage('/admin/website/leads');
  if (!session.permissions.has('platform.view')) return <AdminForbidden />;
  const leads = await readLeads();
  return (
    <>
      <PageHeader
        title="طلبات التواصل"
        description="طلبات «اطلب عرضًا» من موقع المنصة. تواصل مع الشركة ثم حدّث حالة الطلب."
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/website">
              <ArrowRight size={16} aria-hidden /> محرر الموقع
            </Link>
          </Button>
        }
      />
      <LeadsTable initial={leads} canEdit={session.permissions.has('site.manage')} />
    </>
  );
}
