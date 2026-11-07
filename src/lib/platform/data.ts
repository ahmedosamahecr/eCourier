/**
 * Server-side loaders for the console screens: join tenants with their subscription, plan and
 * applicant counts into list rows (src/lib/platform/queries.ts does the pure work).
 */
import { getAllApplicants, getPlans, getVendorSubscriptions, getVendors } from '@/lib/repository';
import { applicantCounts, buildTenantRow, type TenantRow } from './queries';

export async function loadTenantRows(now = Date.now()): Promise<TenantRow[]> {
  const [vendors, subscriptions, plans, applicants] = await Promise.all([getVendors(), getVendorSubscriptions(), getPlans(), getAllApplicants()]);
  const counts = applicantCounts(applicants, now);
  return vendors.map((vendor) => {
    const subscription = subscriptions.find((s) => s.vendor_id === vendor.id) ?? null;
    const plan = subscription ? plans.find((p) => p.id === subscription.plan_id) ?? null : null;
    const count = counts.get(vendor.id) ?? { activeCouriers: 0, applicants30d: 0 };
    return buildTenantRow({ vendor, subscription, planName: plan?.name ?? null, activeCouriers: count.activeCouriers, applicants30d: count.applicants30d }, now);
  });
}
