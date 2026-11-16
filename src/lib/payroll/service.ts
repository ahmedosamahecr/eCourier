import type { Applicant, Branch, DashboardApplicant, Payslip, Project, ServiceFee } from '@/types';
import {
  addNote,
  getApplicantsByVendor,
  getBranchById,
  getBranchesByVendor,
  getPayslip,
  getPayslipsByWeek,
  getProjectById,
  getProjectsByVendor,
  savePayslip,
  serviceFeesForWeek,
  withoutCredentials,
  withoutIdentity,
  withRepositoryRead,
  type SavePayslipInput,
} from '@/lib/repository';
import { effectiveTermsOf } from './format';
import type { PayslipWeekInput } from './rules';

/** Everything the payroll page shows for one week. */
export interface WeekData {
  week_start: string;
  /** Activated couriers, whether or not they have a payslip this week. */
  couriers: DashboardApplicant[];
  payslips: Payslip[];
  projects: Project[];
  branches: Branch[];
  /** Fees of each courier's active subscriptions for this week, by applicant id (for live previews). */
  service_fees: Record<string, ServiceFee[]>;
}

/** Reads the whole week from one repository snapshot (one database load, not one per courier). */
export function loadWeek(vendorId: string, weekStart: string): Promise<WeekData> {
  return withRepositoryRead(() => readWeek(vendorId, weekStart));
}

async function readWeek(vendorId: string, weekStart: string): Promise<WeekData> {
  const [applicants, payslips, projects, branches] = await Promise.all([
    getApplicantsByVendor(vendorId),
    getPayslipsByWeek(vendorId, weekStart),
    getProjectsByVendor(vendorId),
    getBranchesByVendor(vendorId),
  ]);
  // Payroll never needs the national id or the identity documents, so they do not travel to the browser.
  const couriers = applicants.filter((a) => a.status === 'activated').map((a) => withoutIdentity(withoutCredentials(a)));
  const fees = await Promise.all(couriers.map((c) => serviceFeesForWeek(c.id, weekStart)));
  const service_fees: Record<string, ServiceFee[]> = {};
  couriers.forEach((c, index) => {
    service_fees[c.id] = fees[index];
  });
  return { week_start: weekStart, couriers, payslips, projects, branches, service_fees };
}

/**
 * Server-side payroll operations shared by the API routes: resolving a courier's branch terms and
 * saving a week. Pure rules live in engine.ts and rules.ts; storage in repository.ts.
 */

export type SaveWeekOutcome =
  | { ok: true; payslip: Payslip; created: boolean }
  | { ok: false; status: number; error: string; field?: string };

/** The project and branch a courier is assigned to, with the terms the branch pays today. */
export async function resolveAssignment(applicant: Applicant): Promise<{ project: Project; branch: Branch } | null> {
  if (!applicant.branch_id) return null;
  const branch = await getBranchById(applicant.branch_id);
  const project = branch ? await getProjectById(branch.project_id) : null;
  if (!branch || !project || project.vendor_id !== applicant.vendor_id) return null;
  return { project, branch };
}

/**
 * Saves (creates or recalculates) one courier's week from the team's input. Keeps the existing
 * payslip's terms snapshot unless `refreshTerms` asks for the branch's current terms. Paid payslips
 * are closed: the caller must reopen them first.
 */
export async function saveWeek(applicant: Applicant, input: PayslipWeekInput, options: { refreshTerms?: boolean } = {}): Promise<SaveWeekOutcome> {
  if (applicant.status !== 'activated') return { ok: false, status: 409, error: 'التقفيلات للمناديب المفعّلين فقط' };
  const assignment = await resolveAssignment(applicant);
  if (!assignment) return { ok: false, status: 409, error: 'عيّن المندوب على مشروع وفرع أولًا (من ملفه، قسم العمل)', field: 'branch_id' };

  const existing = await getPayslip(applicant.id, input.week_start);
  if (existing?.status === 'paid') return { ok: false, status: 409, error: 'هذه التقفيلة مدفوعة ومقفولة. أعد فتحها أولًا.' };

  const currentTerms = effectiveTermsOf(assignment.branch, assignment.project);
  if (!currentTerms) return { ok: false, status: 409, error: 'لا توجد شروط محاسبة للفرع' };
  // A payslip keeps the terms it was created with; "refresh" copies the branch's current ones.
  const terms = existing && !options.refreshTerms ? existing.terms_snapshot : currentTerms;
  // Fees follow the subscriptions as they are now, so a new subscription shows up on the next save.
  const serviceFees = await serviceFeesForWeek(applicant.id, input.week_start);

  const saveInput: SavePayslipInput = {
    applicant,
    weekStart: input.week_start,
    terms,
    projectId: existing && !options.refreshTerms ? existing.project_id : assignment.project.id,
    branchId: existing && !options.refreshTerms ? existing.branch_id : assignment.branch.id,
    days: input.days,
    extras: input.extras,
    serviceFees,
  };
  const payslip = await savePayslip(saveInput);
  return { ok: true, payslip, created: !existing };
}

/** An internal note on the courier's file for payroll events, so the team sees the history. */
export async function notePayroll(applicant: Applicant, message: string): Promise<void> {
  await addNote(applicant.id, 'vendor', applicant.vendor_id, 'فريق المرتبات', message, false);
}
