import type { Applicant, OptionalService, ServiceSubscription } from '@/types';
import { endSubscription, getPayslip, getServiceById, getSubscriptionsByApplicant, startSubscription, addNote } from '@/lib/repository';
import { cairoToday } from '@/lib/egypt/national-id';
import { addDays, weekStartOf } from '@/lib/payroll/engine';

/**
 * Subscription rules for the optional services, shared by the API route and the portal page:
 * a change applies to the current week while its payslip is still unpublished (or not yet entered),
 * otherwise to the next week. So what the courier sees in a published payslip never changes under
 * them, and a new subscription is charged as early as the fee can still be included.
 */
export async function effectiveWeekFor(applicantId: string, now = new Date()): Promise<{ current_week: string; effective_week: string }> {
  const current = weekStartOf(cairoToday(now));
  const payslip = await getPayslip(applicantId, current);
  const locked = payslip !== null && payslip.status !== 'draft';
  return { current_week: current, effective_week: locked ? addDays(current, 7) : current };
}

export type SubscriptionOutcome = { ok: true; subscription: ServiceSubscription; effective_week: string; service: OptionalService } | { ok: false; status: number; error: string };

export async function subscribe(applicant: Applicant, serviceId: string): Promise<SubscriptionOutcome> {
  const service = await getServiceById(serviceId);
  if (!service || service.vendor_id !== applicant.vendor_id) return { ok: false, status: 404, error: 'الخدمة غير موجودة' };
  if (!service.is_active) return { ok: false, status: 409, error: 'هذه الخدمة غير متاحة حاليًا' };
  const open = (await getSubscriptionsByApplicant(applicant.id)).find((s) => s.service_id === service.id && s.ended_week === null);
  if (open) return { ok: false, status: 409, error: 'أنت مشترك بالفعل في هذه الخدمة' };
  const { effective_week } = await effectiveWeekFor(applicant.id);
  const subscription = await startSubscription(applicant.id, service.id, effective_week);
  await addNote(applicant.id, 'applicant', applicant.id, applicant.full_name, `اشترك المندوب في «${service.name}» من البورتال (يبدأ أسبوع ${effective_week}).`, false);
  return { ok: true, subscription, effective_week, service };
}

export async function unsubscribe(applicant: Applicant, serviceId: string): Promise<SubscriptionOutcome> {
  const service = await getServiceById(serviceId);
  if (!service || service.vendor_id !== applicant.vendor_id) return { ok: false, status: 404, error: 'الخدمة غير موجودة' };
  const open = (await getSubscriptionsByApplicant(applicant.id)).find((s) => s.service_id === service.id && s.ended_week === null);
  if (!open) return { ok: false, status: 409, error: 'لا يوجد اشتراك نشط في هذه الخدمة' };
  const { effective_week } = await effectiveWeekFor(applicant.id);
  const ended = await endSubscription(open.id, effective_week);
  if (!ended) return { ok: false, status: 404, error: 'الاشتراك غير موجود' };
  await addNote(applicant.id, 'applicant', applicant.id, applicant.full_name, `ألغى المندوب اشتراك «${service.name}» من البورتال (آخر أسبوع محسوب قبل ${effective_week}).`, false);
  return { ok: true, subscription: ended, effective_week, service };
}
