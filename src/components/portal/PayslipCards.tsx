import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import type { Payslip } from '@/types';
import { cn } from '@/lib/utils';
import { formatPiasters } from '@/lib/money';
import { weekDatesLabel, weekLabel } from '@/lib/payroll/engine';
import { classifyDayOrders } from '@/lib/payroll/presentation';
import { PAYSLIP_STATUS_META, shortDayMonth, weekdayName } from '@/lib/payroll/format';
import { portalPaths } from '@/lib/portal/paths';
import { DayOrderStateBadge } from '@/components/payroll/SalaryBreakdown';

/** The courier-facing status: "قيد الدفع" for published, "تم الدفع" for paid. */
export function PayslipStatusChip({ payslip, className }: { payslip: Payslip; className?: string }) {
  const meta = PAYSLIP_STATUS_META[payslip.status];
  return (
    <span className={cn('inline-flex items-center gap-1.5 h-6 rounded-xs px-2 text-caption font-medium whitespace-nowrap', meta.soft, meta.text, className)}>
      <span className={cn('size-1.5 rounded-full', meta.dot)} aria-hidden />
      {meta.courierLabel}
    </span>
  );
}

/** Shown when the team changed a payslip after the courier could already see it. */
export function UpdatedBadge({ payslip, className }: { payslip: Payslip; className?: string }) {
  if (!payslip.updated_after_publish_at) return null;
  return (
    <span className={cn('inline-flex items-center h-6 rounded-xs px-2 text-caption font-medium bg-info-soft text-info-strong whitespace-nowrap', className)} title="تم تعديل هذه التقفيلة بعد نشرها">
      تم التحديث
    </span>
  );
}

/** One row in the earnings list. */
export function PayslipRow({ slug, payslip }: { slug: string; payslip: Payslip }) {
  return (
    <li>
      <Link href={portalPaths.payslip(slug, payslip.id)} className="flex items-center gap-3 px-4 py-3 rounded-md hover:bg-accent transition-colors duration-150 min-h-[4.5rem]">
        <div className="min-w-0 flex-1">
          <p className="text-small font-bold">{weekLabel(payslip.week_start)}</p>
          <p className="text-caption font-normal text-muted-foreground"><bdi>{weekDatesLabel(payslip.week_start)}</bdi></p>
          <div className="mt-1.5 flex items-center gap-2">
            <PayslipStatusChip payslip={payslip} />
            <UpdatedBadge payslip={payslip} />
          </div>
        </div>
        <div className="text-start">
          <p className={cn('text-body font-bold tabular-nums whitespace-nowrap', payslip.result.net_piasters < 0 && 'text-danger-strong')}>{formatPiasters(payslip.result.net_piasters)}</p>
          <p className="text-caption font-normal text-muted-foreground whitespace-nowrap">
            {payslip.result.worked_days} أيام · {payslip.result.total_orders} طلب
          </p>
        </div>
        <ChevronLeft size={18} className="text-muted-foreground shrink-0" aria-hidden />
      </Link>
    </li>
  );
}

/** The 7-day grid of a payslip: orders, order state, and the engine-provided day amount. */
export function PayslipDaysTable({ payslip }: { payslip: Payslip }) {
  const night = payslip.terms_snapshot.night_enabled;
  const classifiedDays = classifyDayOrders(payslip.result.days);
  return (
    <div className="relative overflow-x-auto rounded-md border">
      <table className="w-full text-small">
        <thead>
          <tr className="bg-subtle text-caption text-muted-foreground">
            <th scope="col" className="text-start font-medium px-4 py-2">
              اليوم
            </th>
            <th scope="col" className="text-center font-medium px-2 py-2">
              {night ? 'نهاري' : 'طلبات'}
            </th>
            {night && (
              <th scope="col" className="text-center font-medium px-2 py-2">
                ليلي
              </th>
            )}
            <th scope="col" className="text-end font-medium px-4 py-2">
              المبلغ
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {payslip.result.days.map((day, index) => {
            const orderState = classifiedDays[index];
            return (
              <tr key={day.date} className={cn(!day.worked && 'text-muted-foreground')}>
                <td className="px-4 py-2.5">
                  <span className="font-semibold">{weekdayName(day.date)}</span>
                  <span className="text-caption font-normal text-muted-foreground ms-2" dir="ltr">
                    {shortDayMonth(day.date)}
                  </span>
                  <div className="mt-1.5">
                    <DayOrderStateBadge state={orderState.state} orders={orderState.orders} />
                  </div>
                </td>
                <td className="text-center tabular-nums px-2 py-2.5">{day.worked ? day.day_orders : '—'}</td>
                {night && <td className="text-center tabular-nums px-2 py-2.5">{day.worked ? day.night_orders : '—'}</td>}
                <td className="text-end tabular-nums px-4 py-2.5 font-semibold">{day.worked ? formatPiasters(day.total_piasters) : 'إجازة'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
