import type { Applicant, Branch, OptionalService, Payslip, Project, ServiceSubscription } from '@/types';
import { getBranchById, getPayslipsByApplicant, getProjectById, getServicesByVendor, getSubscriptionsByApplicant } from '@/lib/repository';

/** What a courier sees: published and paid payslips only, newest week first. Drafts stay with the team. */
export async function portalPayslips(applicantId: string): Promise<Payslip[]> {
  const all = await getPayslipsByApplicant(applicantId);
  return all.filter((p) => p.status !== 'draft');
}

export async function portalPayslip(applicantId: string, payslipId: string): Promise<Payslip | null> {
  const visible = await portalPayslips(applicantId);
  return visible.find((p) => p.id === payslipId) ?? null;
}

/** The courier's project and branch (null when the team has not assigned them yet). */
export async function portalAssignment(applicant: Applicant): Promise<{ project: Project | null; branch: Branch | null }> {
  const branch = applicant.branch_id ? await getBranchById(applicant.branch_id) : null;
  const project = branch ? await getProjectById(branch.project_id) : applicant.project_id ? await getProjectById(applicant.project_id) : null;
  return { project, branch };
}

export interface PortalServiceView {
  service: OptionalService;
  /** The open subscription (not ended), when the courier has one. */
  subscription: ServiceSubscription | null;
}

/** Active services of the vendor, each with the courier's open subscription when there is one. */
export async function portalServices(applicant: Applicant): Promise<PortalServiceView[]> {
  const [services, subscriptions] = await Promise.all([getServicesByVendor(applicant.vendor_id), getSubscriptionsByApplicant(applicant.id)]);
  return services
    .filter((service) => service.is_active || subscriptions.some((s) => s.service_id === service.id && s.ended_week === null))
    .map((service) => ({ service, subscription: subscriptions.find((s) => s.service_id === service.id && s.ended_week === null) ?? null }));
}
