import { getPlans, getVendorSubscriptions } from '@/lib/repository';
import { requireAdminPage } from '@/lib/platform/session';
import { PageHeader } from '@/components/ui/Primitives';
import { AdminForbidden } from '@/components/admin/AdminForbidden';
import { PlansManager } from '@/components/admin/PlansManager';

export const metadata = { title: 'الباقات | إدارة المنصة' };
export const dynamic = 'force-dynamic';

export default async function PlansPage() {
  const session = await requireAdminPage('/admin/plans');
  if (!session.permissions.has('platform.view')) return <AdminForbidden />;
  const [plans, subscriptions] = await Promise.all([getPlans(), getVendorSubscriptions()]);
  const withUsage = plans.map((p) => ({ ...p, tenant_count: subscriptions.filter((s) => s.plan_id === p.id).length }));
  return (
    <>
      <PageHeader title="الباقات" description="أسعار الاشتراك الشهري والسنوي، وما تفتحه كل باقة للشركات. الأرشفة تخفي الباقة من إنشاء الشركات دون المساس بالمشتركين فيها." />
      <PlansManager plans={withUsage} canEdit={session.permissions.has('catalog.manage')} />
    </>
  );
}
