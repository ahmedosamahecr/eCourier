import type { PayslipResult } from '@/lib/payroll/engine';
import {
  SALARY_COPY,
  salarySummaryValues,
  type BonusAndTipsInput,
  type DayOrderState,
  type SalarySurface,
} from '@/lib/payroll/presentation';
import { formatPiasters } from '@/lib/money';
import { cn } from '@/lib/utils';

export function SalaryBreakdownSummary({
  extras,
  result,
  surface = 'light',
  className,
}: {
  extras: BonusAndTipsInput;
  result: Pick<PayslipResult, 'net_piasters'>;
  surface?: SalarySurface;
  className?: string;
}) {
  const values = salarySummaryValues(extras, result);
  const dark = surface === 'dark';
  const muted = dark ? 'text-on-navy-muted' : 'text-muted-foreground';
  const strong = dark ? 'text-on-navy' : 'text-foreground';
  const line = dark ? 'border-on-navy/20' : 'border-border';

  return (
    <section
      aria-labelledby="salary-summary-heading"
      className={cn(
        'rounded-md border p-4',
        dark ? 'border-on-navy/20 bg-on-navy/5' : 'border-border bg-subtle',
        className
      )}
    >
      <h3 id="salary-summary-heading" className={cn('text-h3 font-bold', strong)}>
        {SALARY_COPY.heading}
      </h3>
      <dl className="mt-3 space-y-2">
        <SummaryRow
          label={SALARY_COPY.bonusAndTips}
          value={values.bonusAndTipsPiasters}
          labelClassName={muted}
          valueClassName={strong}
        />
        <SummaryRow
          label={SALARY_COPY.afterBonus}
          value={values.afterBonusPiasters}
          labelClassName={muted}
          valueClassName={strong}
        />
        <div className={cn('mt-3 border-t pt-3', line)}>
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <dt className={cn('text-body font-bold', strong)}>
              {SALARY_COPY.finalNet}
              <span className={cn('ms-2 inline-flex rounded-full border px-2 py-0.5 text-caption', line, muted)}>
                صافي نهائي
              </span>
            </dt>
            <dd className={cn('text-numeric font-extrabold tabular-nums whitespace-nowrap', strong)}>
              <bdi dir="ltr">{formatPiasters(values.finalNetPiasters)}</bdi>
            </dd>
          </div>
        </div>
      </dl>
      <p className={cn('mt-4 text-caption font-normal leading-relaxed', muted)}>
        {SALARY_COPY.duplicateExplanation}
      </p>
    </section>
  );
}

function SummaryRow({
  label,
  value,
  labelClassName,
  valueClassName,
}: {
  label: string;
  value: number;
  labelClassName: string;
  valueClassName: string;
}) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <dt className={cn('text-small font-medium [overflow-wrap:anywhere]', labelClassName)}>{label}</dt>
      <dd className={cn('text-body font-bold tabular-nums whitespace-nowrap', valueClassName)}>
        <bdi dir="ltr">{formatPiasters(value)}</bdi>
      </dd>
    </div>
  );
}

const BADGE_STYLES: Record<DayOrderState, { light: string; dark: string; dot: string }> = {
  zero: {
    light: 'border-danger/40 bg-danger-soft text-danger-strong',
    dark: 'border-danger-bright/60 bg-danger-bright/10 text-danger-bright',
    dot: 'bg-danger',
  },
  low: {
    light: 'border-warning/50 bg-warning-soft text-warning-strong',
    dark: 'border-warning-bright/60 bg-warning-bright/10 text-warning-bright',
    dot: 'bg-warning',
  },
  normal: {
    light: 'border-success/40 bg-success-soft text-success-strong',
    dark: 'border-success-bright/60 bg-success-bright/10 text-success-bright',
    dot: 'bg-success',
  },
};

const STATE_LABEL: Record<DayOrderState, string> = {
  zero: SALARY_COPY.zeroOrders,
  low: SALARY_COPY.lowOrders,
  normal: SALARY_COPY.normalOrders,
};

export function DayOrderStateBadge({
  state,
  orders,
  surface = 'light',
  className,
}: {
  state: DayOrderState;
  orders: number;
  surface?: SalarySurface;
  className?: string;
}) {
  const style = BADGE_STYLES[state];
  return (
    <span
      aria-label={`إجمالي طلبات اليوم ${orders}، ${STATE_LABEL[state]}`}
      className={cn(
        'inline-flex min-h-6 max-w-full items-center gap-1.5 rounded-full border px-2 py-0.5 text-[0.6875rem] font-semibold leading-5',
        surface === 'dark' ? style.dark : style.light,
        className
      )}
    >
      <span className={cn('size-1.5 shrink-0 rounded-full', style.dot)} aria-hidden="true" />
      <span>{STATE_LABEL[state]}</span>
    </span>
  );
}
