import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { getPlans } from '@/lib/repository';
import { requireAdminPage } from '@/lib/platform/session';
import { Button } from '@/components/ui/Button';
import { EmptyState, PageHeader } from '@/components/ui/Primitives';
import { AdminForbidden } from '@/components/admin/AdminForbidden';
import { TenantWizard } from '@/components/admin/onboarding/TenantWizard';

export const metadata = { title: 'شركة جديدة | إدارة المنصة' };
export const dynamic = 'force-dynamic';

/**
 * Onboarding wizard (screens.md §4). Provisioning needs tenants.manage and billing.manage, the same
 * pair POST /api/admin/tenants checks. Archived plans are not offered.
 */
export default async function NewTenantPage() {
  const session = await requireAdminPage('/admin/tenants/new');
  if (!session.permissions.has('tenants.manage') || !session.permissions.has('billing.manage')) return <AdminForbidden />;
  const plans = (await getPlans()).filter((p) => !p.is_archived).sort((a, b) => a.sort_order - b.sort_order || a.monthly_price_piasters - b.monthly_price_piasters);
  return (
    <>
      <PageHeader
        title="شركة جديدة"
        description="إضافة شركة توصيل إلى المنصة في 5 خطوات: البيانات، الباقة، الهوية، المزايا، ثم المراجعة والإنشاء."
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/tenants">
              <ArrowRight size={16} aria-hidden /> الشركات
            </Link>
          </Button>
        }
      />
      {plans.length === 0 ? (
        <EmptyState
          pattern="parcel"
          title="لا توجد باقات متاحة"
          description="أنشئ باقة واحدة على الأقل قبل إضافة شركة."
          action={
            <Button asChild>
              <Link href="/admin/plans">الباقات</Link>
            </Button>
          }
        />
      ) : (
        <TenantWizard plans={plans} />
      )}
    </>
  );
}
