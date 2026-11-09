import {
  getApplicantsByVendor,
  getBranchesByVendor,
  getProjectsByVendor,
  getServicesByVendor,
  getSubscriptionsByVendor,
  getSupervisorsByVendor,
  getZonesByVendor,
  withoutStaffCredentials,
} from '@/lib/repository';
import { requireStaffPage, staffForClient, type StaffSession } from '@/lib/staff/session';
import type { Permission } from '@/lib/staff/permissions';
import { SettingsView, type SettingsTab } from '@/components/dashboard/SettingsPanels';
import { ForbiddenPage } from '@/components/dashboard/ForbiddenPage';
import { getTenantEntitlements } from '@/lib/platform/entitlements-server';

export const metadata = { title: 'الإعدادات' };
// Reads the in-memory repository, so render per request.
export const dynamic = 'force-dynamic';

/** Which permission opens each tab. The API behind every tab checks the same permission. */
const TAB_PERMISSION: Record<SettingsTab, Permission> = {
  calculator: 'vendor.settings',
  appearance: 'vendor.settings',
  content: 'vendor.settings',
  zones: 'vendor.settings',
  projects: 'vendor.settings',
  services: 'services.manage',
  team: 'team.manage',
};
const TAB_ORDER: SettingsTab[] = ['calculator', 'appearance', 'content', 'zones', 'team', 'projects', 'services'];

function allowedTabsFor(session: StaffSession): SettingsTab[] {
  return TAB_ORDER.filter((tab) => session.permissions.has(TAB_PERMISSION[tab]));
}

export default async function SettingsPage({ searchParams }: { searchParams: { tab?: string } }) {
  const session = await requireStaffPage('/dashboard/settings');
  const entitlements = await getTenantEntitlements(session.vendor.id);
  const allowedTabs = allowedTabsFor(session).filter((tab) => {
    if (session.support) return true;
    if (tab === 'services') return entitlements.has('optional_services');
    if (tab === 'content') return entitlements.has('landing_cms');
    return true;
  });
  if (allowedTabs.length === 0) return <ForbiddenPage />;
  const { vendor } = session;

  const [zones, supervisors, projects, branches, services, subscriptions, applicants] = await Promise.all([
    getZonesByVendor(vendor.id),
    getSupervisorsByVendor(vendor.id),
    getProjectsByVendor(vendor.id),
    getBranchesByVendor(vendor.id),
    getServicesByVendor(vendor.id),
    getSubscriptionsByVendor(vendor.id),
    getApplicantsByVendor(vendor.id),
  ]);

  const requested = searchParams.tab as SettingsTab;
  const initialTab = allowedTabs.includes(requested) ? requested : allowedTabs[0];

  const serviceSubscribers: Record<string, number> = {};
  for (const subscription of subscriptions) {
    if (subscription.ended_week === null) serviceSubscribers[subscription.service_id] = (serviceSubscribers[subscription.service_id] ?? 0) + 1;
  }
  const courierCounts: Record<string, number> = {};
  for (const applicant of applicants) {
    if (applicant.status === 'activated' && applicant.branch_id) courierCounts[applicant.branch_id] = (courierCounts[applicant.branch_id] ?? 0) + 1;
  }

  return (
    <SettingsView
      vendor={vendor}
      staff={staffForClient(session)}
      zones={zones}
      // The team list reaches the browser only for team.manage; other roles get the count-free empty list.
      supervisors={allowedTabs.includes('team') ? supervisors.map(withoutStaffCredentials) : []}
      projects={projects}
      branches={branches}
      services={services}
      serviceSubscribers={serviceSubscribers}
      courierCounts={courierCounts}
      allowedTabs={allowedTabs}
      initialTab={initialTab}
      customBranding={Boolean(session.support) || entitlements.has('custom_branding')}
    />
  );
}
