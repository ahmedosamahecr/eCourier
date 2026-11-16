import type { Branch, PayTerms, Payslip, PayslipStatus, Project } from '@/types';
import { formatPiasters } from '@/lib/money';

/** Display helpers shared by the dashboard and the courier portal. */

export const PAYSLIP_STATUS_META: Record<PayslipStatus, { label: string; courierLabel: string; soft: string; text: string; dot: string }> = {
  draft: { label: 'مسودة', courierLabel: 'مسودة', soft: 'bg-muted', text: 'text-muted-foreground', dot: 'bg-muted-foreground' },
  published: { label: 'منشورة', courierLabel: 'قيد الدفع', soft: 'bg-warning-soft', text: 'text-warning-strong', dot: 'bg-warning' },
  paid: { label: 'تم الدفع', courierLabel: 'تم الدفع', soft: 'bg-success-soft', text: 'text-success-strong', dot: 'bg-success' },
};

/** "يومية 100 + 50 ج.م/طلب نهاري و70 ليلي" */
export function describeTerms(terms: PayTerms): string {
  const parts: string[] = [];
  if (terms.daily_piasters > 0) parts.push(`يومية ${formatPiasters(terms.daily_piasters)}`);
  if (terms.night_enabled) {
    parts.push(`${formatPiasters(terms.day_order_piasters)} للطلب النهاري و${formatPiasters(terms.night_order_piasters)} للليلي`);
  } else {
    parts.push(`${formatPiasters(terms.day_order_piasters)} للطلب`);
  }
  return parts.join(' + ');
}

/** The terms a branch pays: its own override, else its project's default. Null when unknown. */
export function effectiveTermsOf(branch: Branch | null | undefined, project: Project | null | undefined): PayTerms | null {
  if (!branch || !project) return null;
  return branch.terms_override ?? project.default_terms;
}

/** "Amazon Now · مدينة نصر" */
export function branchFullName(branch: Branch | null | undefined, project: Project | null | undefined): string {
  if (!branch) return 'بدون فرع';
  return project ? `${project.name} · ${branch.name}` : branch.name;
}

export const WEEKDAY_SHORT = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

/** The weekday name of a YYYY-MM-DD date (Sunday first). */
export function weekdayName(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  return WEEKDAY_SHORT[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
}

/** "4/10" for a day inside a week header. */
export function shortDayMonth(isoDate: string): string {
  const [, month, day] = isoDate.split('-').map(Number);
  return `${day}/${month}`;
}

export function payslipHasExceptions(payslip: Payslip): boolean {
  return payslip.result.exceptions.length > 0;
}

export const EXCEPTION_LABELS: Record<Payslip['result']['exceptions'][number], string> = {
  MISSING_TERMS: 'لا توجد شروط محاسبة تدفع شيئًا',
  NO_WORKED_DAYS: 'لا توجد أيام فيها طلبات',
  NEGATIVE_NET: 'الصافي بالسالب',
};
