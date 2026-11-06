import { notFound } from 'next/navigation';
import {
  getApplicantsByVendor,
  getBranchesByVendor,
  getProjectsByVendor,
  getServicesByVendor,
  getSubscriptionsByVendor,
  getSupervisorsByVendor,
  getVendorById,
  getZonesByVendor,
} from '@/lib/repository';
import { DEMO_VENDOR_ID } from '@/lib/constants';
import { SettingsView, type SettingsTab } from '@/components/dashboard/SettingsPanels';

export const metadata = { title: 'الإعدادات' };
// Reads the in-memory repository, so render per request.
export const dynamic = 'force-dynamic';

const TABS: SettingsTab[] = ['calculator', 'appearance', 'zones', 'team', 'projects', 'services'];

export default async function SettingsPage({ searchParams }: { searchParams: { tab?: string } }) {
  const [vendor, zones, supervisors, projects, branches, services, subscriptions, applicants] = await Promise.all([
    getVendorById(DEMO_VENDOR_ID),
    getZonesByVendor(DEMO_VENDOR_ID),
    getSupervisorsByVendor(DEMO_VENDOR_ID),
    getProjectsByVendor(DEMO_VENDOR_ID),
    getBranchesByVendor(DEMO_VENDOR_ID),
    getServicesByVendor(DEMO_VENDOR_ID),
    getSubscriptionsByVendor(DEMO_VENDOR_ID),
    getApplicantsByVendor(DEMO_VENDOR_ID),
  ]);
  if (!vendor) notFound();

  const initialTab = TABS.includes(searchParams.tab as SettingsTab) ? (searchParams.tab as SettingsTab) : 'calculator';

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
      zones={zones}
      supervisors={supervisors}
      projects={projects}
      branches={branches}
      services={services}
      serviceSubscribers={serviceSubscribers}
      courierCounts={courierCounts}
      initialTab={initialTab}
    />
  );
}
