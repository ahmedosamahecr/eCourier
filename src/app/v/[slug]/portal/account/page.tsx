import { Bike, Building2, CalendarDays, MapPin, Phone, UserRound } from 'lucide-react';
import { requirePortalPage, toPortalApplicant } from '@/lib/portal/session';
import { portalAssignment } from '@/lib/portal/data';
import { getSupervisorsByVendor, getZonesByVendor } from '@/lib/repository';
import { documentViewsOf } from '@/lib/documents-server';
import { PORTAL_SESSION_TTL_SECONDS } from '@/lib/security/signing';
import { VEHICLE_META } from '@/lib/constants';
import { branchFullName } from '@/lib/payroll/format';
import { formatDate } from '@/lib/utils';
import { PortalShell } from '@/components/portal/PortalShell';
import { AccountSettings, ProfileFacts, ProfileHeader, type ProfileFact } from '@/components/portal/AccountProfile';
import { LogoutButton } from '@/components/portal/AccountSections';
import { Card } from '@/components/ui/Card';

export const metadata = { title: 'حسابي' };

/**
 * The courier's profile: identity header, read-only work details, then settings as collapsible
 * rows (payout method, documents, password), and sign-out last. `?open=payout` arrives from the
 * home page alert and opens that row.
 */
export default async function AccountPage({ params, searchParams }: { params: { slug: string }; searchParams: { open?: string } }) {
  const { vendor, applicant } = await requirePortalPage(params.slug);
  const [{ project, branch }, zones, supervisors] = await Promise.all([
    portalAssignment(applicant),
    getZonesByVendor(vendor.id),
    getSupervisorsByVendor(vendor.id),
  ]);
  const zone = zones.find((z) => z.id === applicant.zone_id) ?? null;
  const supervisor = supervisors.find((s) => s.id === applicant.assigned_supervisor_id) ?? null;
  const portalApplicant = toPortalApplicant(applicant);
  // Document links are signed for the length of the portal session, so the page can sit open.
  const documents = documentViewsOf(applicant, PORTAL_SESSION_TTL_SECONDS);
  const initialOpen = searchParams.open === 'payout' || searchParams.open === 'documents' || searchParams.open === 'password' ? searchParams.open : null;

  const facts: ProfileFact[] = [
    { label: 'الموبايل', value: applicant.phone, ltr: true, icon: <Phone size={15} /> },
    { label: 'المركبة', value: VEHICLE_META[applicant.vehicle_type].label, icon: <Bike size={15} /> },
    { label: 'المنطقة', value: zone?.zone_name ?? 'غير محددة', icon: <MapPin size={15} /> },
    { label: 'المشروع والفرع', value: branchFullName(branch, project), icon: <Building2 size={15} /> },
    { label: 'المشرف', value: supervisor?.name ?? 'لم يُعيَّن بعد', icon: <UserRound size={15} /> },
    { label: 'تاريخ التقديم', value: formatDate(applicant.created_at), icon: <CalendarDays size={15} /> },
  ];

  return (
    <PortalShell vendor={vendor} applicant={portalApplicant}>
      <div className="space-y-4">
        <Card className="p-5">
          <ProfileHeader
            name={applicant.full_name}
            status={applicant.status}
            code={applicant.application_code}
            username={applicant.portal_username}
          />
        </Card>

        <section aria-labelledby="work-details">
          <h2 id="work-details" className="px-1 mb-2 text-caption text-muted-foreground">
            بيانات العمل
          </h2>
          <Card className="px-5 py-4">
            <ProfileFacts facts={facts} />
          </Card>
          <p className="px-1 mt-2 text-caption font-normal text-muted-foreground">لتغيير بياناتك الشخصية أو منطقتك تواصل مع مشرفك.</p>
        </section>

        <section aria-labelledby="account-settings">
          <h2 id="account-settings" className="px-1 mb-2 text-caption text-muted-foreground">
            الإعدادات
          </h2>
          <AccountSettings
            slug={vendor.slug}
            applicant={portalApplicant}
            vehicle={applicant.vehicle_type}
            documents={documents}
            canUpload={applicant.status !== 'rejected'}
            initialOpen={initialOpen}
          />
        </section>

        <div className="pt-2">
          <LogoutButton slug={vendor.slug} />
        </div>
      </div>
    </PortalShell>
  );
}
