import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ExternalLink, FileText, ShieldAlert, Truck, Users, Wallet } from 'lucide-react';
import {
  getApplicantsByVendor,
  getAuditEvents,
  getCouponById,
  getCouponRedemptions,
  getEntitlementOverrides,
  getPaymentsByVendor,
  getPayslipsByVendor,
  getPlans,
  getSupervisorsByVendor,
  getVendorById,
  getVendorSubscription,
  withoutStaffCredentials,
} from '@/lib/repository';
import { requireAdminPage } from '@/lib/platform/session';
import { effectiveStatus } from '@/lib/platform/billing';
import { isOverrideActive } from '@/lib/platform/entitlements';
import { Card, SectionHeading } from '@/components/ui/Card';
import { KpiCard, KpiGrid } from '@/components/ui/KpiCard';
import { Alert } from '@/components/ui/Alert';
import { AdminForbidden } from '@/components/admin/AdminForbidden';
import { AuditList } from '@/components/admin/AuditList';
import { MoneyKpiCard } from '@/components/admin/kit';
import { TenantProfile } from '@/components/admin/tenant/TenantProfile';
import { TenantBilling } from '@/components/admin/tenant/TenantBilling';
import { StaffTable } from '@/components/admin/tenant/TenantStaff';

export const dynamic = 'force-dynamic';

const SECTIONS = [
  ['profile', 'الملف'],
  ['billing', 'الباقة والفوترة'],
  ['usage', 'الاستخدام'],
  ['staff', 'الفريق'],
  ['content', 'محتوى الصفحة'],
  ['activity', 'السجل'],
] as const;

const DAY = 24 * 60 * 60 * 1000;

/**
 * Tenant detail (screens.md §3b): one scrollable page with every section, so a support agent never
 * hunts across pages mid-call. Entitlement overrides open as a focused screen from the billing block.
 */
export default async function TenantDetailPage({ params }: { params: { id: string } }) {
  const session = await requireAdminPage(`/admin/tenants/${params.id}`);
  if (!session.permissions.has('platform.view')) return <AdminForbidden />;
  const vendor = await getVendorById(params.id);
  if (!vendor) notFound();
  const now = Date.now();

  const [subscription, plans, payments, staff, applicants, payslips, events, overrides] = await Promise.all([
    getVendorSubscription(vendor.id),
    getPlans(),
    getPaymentsByVendor(vendor.id),
    getSupervisorsByVendor(vendor.id),
    getApplicantsByVendor(vendor.id),
    getPayslipsByVendor(vendor.id),
    getAuditEvents({ vendorId: vendor.id, limit: 100 }),
    getEntitlementOverrides(vendor.id),
  ]);
  const plan = subscription ? plans.find((p) => p.id === subscription.plan_id) ?? null : null;
  const redemption = subscription?.coupon_redemption_id ? (await getCouponRedemptions({ vendorId: vendor.id })).find((r) => r.id === subscription.coupon_redemption_id) : null;
  const coupon = redemption ? await getCouponById(redemption.coupon_id) : null;
  const effective = effectiveStatus(vendor, now);

  const monthStart = new Date(now);
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const activeCouriers = applicants.filter((a) => a.status === 'activated').length;
  const applicantsThisMonth = applicants.filter((a) => Date.parse(a.created_at) >= monthStart.getTime()).length;
  const recentPaid = payslips.filter((p) => p.status === 'paid' && now - Date.parse(p.updated_at) <= 30 * DAY);
  const payrollVolume = recentPaid.reduce((sum, p) => sum + p.result.net_piasters, 0);
  const hasActiveOwner = staff.some((s) => s.is_owner && s.is_active);

  return (
    <div className="space-y-5">
      <nav aria-label="أقسام ملف الشركة" className="sticky top-0 z-30 -mx-5 lg:-mx-8 px-5 lg:px-8 py-2 bg-background/90 backdrop-blur border-b flex gap-1 overflow-x-auto">
        <Link href="/admin/tenants" className="shrink-0 inline-flex h-8 items-center px-3 rounded-full text-caption text-muted-foreground hover:bg-accent">← الشركات</Link>
        {SECTIONS.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="shrink-0 inline-flex h-8 items-center px-3 rounded-full text-caption hover:bg-accent">
            {label}
          </a>
        ))}
      </nav>

      {!hasActiveOwner && (
        <Alert tone="warning" title="لا يوجد مالك نشط لهذه الشركة">
          حساب المالك معطَّل، فلا يستطيع أحد إدارة فريق الشركة من لوحتها. أعد تعيين كلمة مرور المالك ثم فعّل حسابه من قسم الفريق.
        </Alert>
      )}

      <TenantProfile
        vendor={vendor}
        effectiveStatus={effective.status}
        stale={effective.stale}
        planLabel={plan ? `${plan.name} · ${subscription?.billing_interval === 'annual' ? 'سنوي' : 'شهري'}` : null}
        canManage={session.permissions.has('tenants.manage')}
        canImpersonate={session.permissions.has('tenants.impersonate')}
        now={now}
      />

      <TenantBilling
        vendor={vendor}
        subscription={subscription}
        plan={plan}
        plans={plans}
        couponCode={coupon?.code ?? null}
        payments={[...payments].sort((a, b) => Date.parse(b.paid_at) - Date.parse(a.paid_at))}
        overrideCount={overrides.filter((o) => isOverrideActive(o, now)).length}
        canBill={session.permissions.has('billing.manage')}
        now={now}
      />

      <section id="usage" className="scroll-mt-24">
        <SectionHeading title="الاستخدام" description="أرقام حية من بيانات الشركة." />
        <KpiGrid>
          <KpiCard label="مناديب مفعّلون" value={activeCouriers} icon={<Truck size={18} />} tone="success" hint={`من ${applicants.length} متقدم`} />
          <KpiCard label="متقدمون هذا الشهر" value={applicantsThisMonth} icon={<FileText size={18} />} tone="info" />
          <MoneyKpiCard label="مرتبات مدفوعة (30 يومًا)" value={payrollVolume} icon={<Wallet size={18} />} tone="brand" hint={`${recentPaid.length} تقفيلة`} />
          <KpiCard label="أعضاء الفريق" value={staff.filter((s) => s.is_active).length} icon={<Users size={18} />} tone="navy" hint={`${staff.length} حساب`} />
        </KpiGrid>
      </section>

      <Card id="staff" className="overflow-hidden scroll-mt-24">
        <div className="p-6 pb-4">
          <SectionHeading title="فريق الشركة" description="للعرض، مع إجراءين طارئين: إعادة تعيين كلمة المرور والتعطيل. إضافة أعضاء تتم من لوحة الشركة نفسها." className="mb-0" />
        </div>
        <StaffTable staff={staff.map(withoutStaffCredentials)} canEmergency={session.permissions.has('staff.emergency')} />
      </Card>

      <Card id="content" className="p-6 scroll-mt-24">
        <SectionHeading title="محتوى صفحة التقديم" description="مراجعة ما يراه المتقدمون، والتعديل الطارئ لمدير المنصة." className="mb-4" />
        <Alert tone="info" icon={<ShieldAlert size={16} />}>
          نصوص الصفحة (العنوان، لماذا تنضم، كيف تبدأ، الأسئلة الشائعة) لم تصبح بيانات قابلة للتحرير بعد؛ ستُتاح مراجعتها وتعديلها الطارئ هنا فور إطلاق محرر المحتوى للشركات، بنفس البيانات بلا نظام منفصل.
        </Alert>
        <a href={`/v/${vendor.slug}`} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 text-small text-primary-strong hover:underline">
          فتح الصفحة العامة <ExternalLink size={14} />
        </a>
      </Card>

      <Card id="activity" className="overflow-hidden scroll-mt-24">
        <div className="p-6 pb-2">
          <SectionHeading title="سجل الإجراءات" description="كل إجراء من المنصة على هذه الشركة: من نفّذه، ومتى، وما الذي تغيّر." className="mb-0" />
        </div>
        <AuditList events={events} />
      </Card>
    </div>
  );
}
