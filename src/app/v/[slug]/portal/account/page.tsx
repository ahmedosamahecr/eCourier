import { requirePortalPage, toPortalApplicant } from '@/lib/portal/session';
import { portalAssignment } from '@/lib/portal/data';
import { getSupervisorsByVendor, getZonesByVendor } from '@/lib/repository';
import { documentViewsOf } from '@/lib/documents-server';
import { PORTAL_SESSION_TTL_SECONDS } from '@/lib/security/signing';
import { VEHICLE_META } from '@/lib/constants';
import { branchFullName } from '@/lib/payroll/format';
import { formatDate } from '@/lib/utils';
import { PortalHeading, PortalShell } from '@/components/portal/PortalShell';
import { LogoutButton, PayoutMethodForm, PortalDocuments } from '@/components/portal/AccountSections';
import { ChangePasswordForm } from '@/components/portal/ChangePasswordForm';
import { Card, SectionHeading } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Primitives';
import { ApplicantStatusBadge } from '@/components/ui/Badge';

export const metadata = { title: 'حسابي' };

export default async function AccountPage({ params }: { params: { slug: string } }) {
  const { vendor, applicant } = await requirePortalPage(params.slug);
  const [{ project, branch }, zones, supervisors] = await Promise.all([portalAssignment(applicant), getZonesByVendor(vendor.id), getSupervisorsByVendor(vendor.id)]);
  const zone = zones.find((z) => z.id === applicant.zone_id) ?? null;
  const supervisor = supervisors.find((s) => s.id === applicant.assigned_supervisor_id) ?? null;
  const portalApplicant = toPortalApplicant(applicant);
  // Document links are signed for the length of the portal session, so the page can sit open.
  const documents = documentViewsOf(applicant, PORTAL_SESSION_TTL_SECONDS);

  // `ltr` marks Latin codes and numbers so they read left-to-right inside the Arabic layout.
  const facts: { label: string; value: string; ltr?: boolean; wide?: boolean }[] = [
    { label: 'كود التقديم', value: applicant.application_code, ltr: true },
    { label: 'اسم المستخدم', value: applicant.portal_username ?? '—', ltr: true },
    { label: 'الموبايل', value: applicant.phone, ltr: true },
    { label: 'المركبة', value: VEHICLE_META[applicant.vehicle_type].label },
    { label: 'المنطقة', value: zone?.zone_name ?? '—' },
    { label: 'المشرف', value: supervisor?.name ?? '—' },
    { label: 'المشروع والفرع', value: branchFullName(branch, project), wide: true },
    { label: 'تاريخ التقديم', value: formatDate(applicant.created_at) },
  ];

  return (
    <PortalShell vendor={vendor} applicant={portalApplicant}>
      <PortalHeading title="حسابي" />

      <Card className="p-5 mb-4">
        <div className="flex items-center gap-4">
          <Avatar name={applicant.full_name} size="lg" />
          <div className="min-w-0">
            <p className="text-body font-bold truncate">{applicant.full_name}</p>
            <div className="mt-1">
              <ApplicantStatusBadge status={applicant.status} size="sm" />
            </div>
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3">
          {facts.map((fact) => (
            <div key={fact.label} className={fact.wide ? 'col-span-2 min-w-0' : 'min-w-0'}>
              <dt className="text-caption text-muted-foreground">{fact.label}</dt>
              <dd className="text-small font-semibold break-words" dir={fact.ltr ? 'ltr' : undefined}>
                {fact.value}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-caption font-normal text-muted-foreground">لتغيير بياناتك الشخصية أو منطقتك تواصل مع مشرفك.</p>
      </Card>

      <Card className="p-5 mb-4">
        <SectionHeading title="طريقة القبض" description="المستحقات تُرسل بهذه الطريقة بعد نشر كل تقفيلة." />
        <PayoutMethodForm slug={vendor.slug} applicant={portalApplicant} />
      </Card>

      <Card className="p-5 mb-4">
        <SectionHeading title="مستنداتي" description="ارفع المستند المجدد من هنا عندما يقترب انتهاء صلاحيته." />
        <PortalDocuments slug={vendor.slug} vehicle={applicant.vehicle_type} documents={documents} canUpload={applicant.status !== 'rejected'} />
      </Card>

      <Card className="p-5 mb-4">
        <SectionHeading title="كلمة المرور" />
        <ChangePasswordForm slug={vendor.slug} firstTime={false} />
      </Card>

      <LogoutButton slug={vendor.slug} />
    </PortalShell>
  );
}
