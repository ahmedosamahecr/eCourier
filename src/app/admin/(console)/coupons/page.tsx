import { getCouponRedemptions, getCoupons, getPlans, getVendors } from '@/lib/repository';
import { requireAdminPage } from '@/lib/platform/session';
import { PageHeader } from '@/components/ui/Primitives';
import { AdminForbidden } from '@/components/admin/AdminForbidden';
import { CouponsManager } from '@/components/admin/CouponsManager';

export const metadata = { title: 'الكوبونات | إدارة المنصة' };
export const dynamic = 'force-dynamic';

export default async function CouponsPage() {
  const session = await requireAdminPage('/admin/coupons');
  if (!session.permissions.has('platform.view')) return <AdminForbidden />;
  const [coupons, redemptions, plans, vendors] = await Promise.all([getCoupons(), getCouponRedemptions(), getPlans(), getVendors()]);
  return (
    <>
      <PageHeader title="الكوبونات" description="أكواد الخصم على الاشتراكات: نسبة أو مبلغ ثابت، لباقات محددة أو للكل، مع عداد استخدام حي." />
      <CouponsManager
        coupons={[...coupons].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))}
        redemptions={redemptions}
        plans={plans.map((p) => ({ id: p.id, name: p.name }))}
        companyNames={Object.fromEntries(vendors.map((v) => [v.id, v.company_name]))}
        canEdit={session.permissions.has('catalog.manage')}
        now={Date.now()}
      />
    </>
  );
}
