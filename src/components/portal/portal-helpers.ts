import type { Payslip } from '@/types';

/**
 * The "version" of a payslip as the courier experiences it: changes when the team publishes,
 * re-publishes or edits after publishing, but not when it is merely marked paid.
 */
export function payslipVersion(payslip: Payslip): string {
  return `${payslip.id}:${payslip.published_at ?? ''}:${payslip.updated_after_publish_at ?? ''}`;
}

/** "محمد" from "محمد سليمان". */
export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? fullName;
}
