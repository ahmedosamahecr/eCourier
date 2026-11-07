import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPlanById, getVendorById, getVendorSubscription } from '@/lib/repository';
import { requireAdminPage } from '@/lib/platform/session';
import { getTenantEntitlements } from '@/lib/platform/entitlements-server';
import { PageHeader } from '@/components/ui/Primitives';
import { Button } from '@/components/ui/Button';
import { AdminForbidden } from '@/components/admin/AdminForbidden';
import { EntitlementsEditor } from '@/components/admin/EntitlementsEditor';

export const dynamic = 'force-dynamic';

export default async function TenantEntitlementsPage({ params }: { params: { id: string } }) {
  const session = await requireAdminPage(`/admin/tenants/${params.id}/entitlements`);
  if (!session.permissions.has('platform.view')) return <AdminForbidden />;
  const vendor = await getVendorById(params.id);
  if (!vendor) notFound();
  const [entitlements, sub] = await Promise.all([getTenantEntitlements(vendor.id), getVendorSubscription(vendor.id)]);
  const plan = sub ? await getPlanById(sub.plan_id) : null;

  return (
    <>
      <PageHeader
        eyebrow={vendor.company_name}
        title="المزايا والحدود"
        description={`القيمة الفعلية لكل ميزة = قيمة باقة «${plan?.name ?? 'بدون باقة'}» ما لم يوجد تجاوز يدوي ساري. التجاوزات تُسجَّل مع سببها.`}
        actions={
          <Button asChild variant="outline">
            <Link href={`/admin/tenants/${vendor.id}#billing`}>العودة لملف الشركة</Link>
          </Button>
        }
      />
      <EntitlementsEditor vendorId={vendor.id} resolved={entitlements.resolved} canEdit={session.permissions.has('entitlements.manage')} />
    </>
  );
}
