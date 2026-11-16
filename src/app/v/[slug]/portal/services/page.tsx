import { HeartHandshake } from 'lucide-react';
import { requirePortalPage, toPortalApplicant } from '@/lib/portal/session';
import { portalServices } from '@/lib/portal/data';
import { effectiveWeekFor } from '@/lib/portal/subscriptions';
import { formatPiasters } from '@/lib/money';
import { getTenantEntitlements } from '@/lib/platform/entitlements-server';
import { PortalHeading, PortalShell } from '@/components/portal/PortalShell';
import { ServicesList } from '@/components/portal/ServicesList';
import { EmptyState } from '@/components/ui/Primitives';
import { Alert } from '@/components/ui/Alert';

export const metadata = { title: 'الخدمات' };

export default async function ServicesPage({ params }: { params: { slug: string } }) {
  const { vendor, applicant } = await requirePortalPage(params.slug);
  const entitlements = await getTenantEntitlements(vendor.id);
  if (!entitlements.has('optional_services')) {
    return (
      <PortalShell vendor={vendor} applicant={toPortalApplicant(applicant)}>
        <PortalHeading title="الخدمات الاختيارية" description="هذه الميزة غير متاحة ضمن باقة الشركة الحالية." />
        <EmptyState pattern="parcel" icon={<HeartHandshake size={24} />} title="الخدمات غير متاحة" description="يمكن لإدارة الشركة التواصل مع إدارة المنصة لتفعيل هذه الميزة." />
      </PortalShell>
    );
  }
  const [items, weeks] = await Promise.all([portalServices(applicant), effectiveWeekFor(applicant.id)]);
  const weeklyTotal = items.filter((i) => i.subscription).reduce((sum, i) => sum + i.service.weekly_fee_piasters, 0);

  return (
    <PortalShell vendor={vendor} applicant={toPortalApplicant(applicant)}>
      <PortalHeading title="الخدمات الاختيارية" description="خدمات يقدّمها لك الفريق مقابل اشتراك أسبوعي يُخصم من تقفيلتك. الاشتراك والإلغاء بيدك." />
      {weeklyTotal > 0 && (
        <Alert tone="teal" compact className="mb-4">
          إجمالي اشتراكاتك: {formatPiasters(weeklyTotal)} أسبوعيًا.
        </Alert>
      )}
      {items.length === 0 ? (
        <EmptyState pattern="parcel" icon={<HeartHandshake size={24} />} title="لا توجد خدمات متاحة حاليًا" description="عندما يضيف الفريق خدمات مثل التأمين الصحي أو صندوق الطوارئ ستظهر هنا." />
      ) : (
        <ServicesList slug={vendor.slug} items={items} effectiveWeek={weeks.effective_week} currentWeek={weeks.current_week} />
      )}
    </PortalShell>
  );
}
