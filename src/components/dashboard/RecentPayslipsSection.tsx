'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Receipt } from 'lucide-react';
import type { Payslip } from '@/types';
import { cn } from '@/lib/utils';
import { formatPiasters } from '@/lib/money';
import { weekDatesLabel, weekLabel } from '@/lib/payroll/engine';
import { PAYSLIP_STATUS_META } from '@/lib/payroll/format';
import { Skeleton } from '@/components/ui/Primitives';
import { Button } from '@/components/ui/Button';

/** The courier's last 4 weeks, with a link into the payroll page for the week. */
export function RecentPayslipsSection({ applicantId }: { applicantId: string }) {
  const [payslips, setPayslips] = useState<Payslip[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/payroll/payslips?applicantId=${encodeURIComponent(applicantId)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { payslips: [] }))
      .then((data: { payslips: Payslip[] }) => !cancelled && setPayslips(data.payslips.slice(0, 4)))
      .catch(() => !cancelled && setPayslips([]));
    return () => {
      cancelled = true;
    };
  }, [applicantId]);

  if (payslips === null) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {payslips.length === 0 ? (
        <p className="text-caption font-normal text-muted-foreground rounded-sm border border-dashed border-border-strong p-4 text-center">لا توجد تقفيلات بعد. أدخل أسبوع المندوب من صفحة المرتبات.</p>
      ) : (
        <ul className="divide-y rounded-md border bg-card">
          {payslips.map((payslip) => {
            const meta = PAYSLIP_STATUS_META[payslip.status];
            return (
              <li key={payslip.id}>
                <Link href={`/dashboard/payroll?week=${payslip.week_start}&open=${encodeURIComponent(payslip.applicant_id)}`} className="flex items-center gap-3 px-4 py-3 hover:bg-accent transition-colors duration-150">
                  <Receipt size={16} className="text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-small font-semibold">{weekLabel(payslip.week_start)}</p>
                    <p className="text-caption font-normal text-muted-foreground"><bdi>{weekDatesLabel(payslip.week_start)}</bdi></p>
                  </div>
                  <span className={cn('inline-flex h-6 items-center gap-1 rounded-full px-2 text-caption', meta.soft, meta.text)}>
                    <span className={cn('size-1.5 rounded-full', meta.dot)} /> {meta.label}
                  </span>
                  <span className="text-small font-bold tabular-nums whitespace-nowrap">{formatPiasters(payslip.result.net_piasters)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Button size="sm" variant="outline" asChild>
        <Link href={`/dashboard/payroll?open=${encodeURIComponent(applicantId)}`}>
          إدخال أسبوع جديد <ArrowLeft size={16} />
        </Link>
      </Button>
    </div>
  );
}
