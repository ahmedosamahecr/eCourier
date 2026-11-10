import type { PayslipLine } from '@/types';
import { cn } from '@/lib/utils';
import { formatPiasters } from '@/lib/money';

/**
 * The lines of a payslip (earnings, then deductions) with gross, deductions and net. Used by the
 * team's entry sheet (dark, inside the navy result box) and the courier's payslip page (light).
 */
export function PayslipLines({
  lines,
  gross,
  deductions,
  net,
  dark = false,
  explain = false,
}: {
  lines: PayslipLine[];
  gross: number;
  deductions: number;
  net: number;
  dark?: boolean;
  /** Show "47 × 50 ج.م" under lines that have a quantity, so the courier sees where the number comes from. */
  explain?: boolean;
}) {
  const earnings = lines.filter((line) => line.kind === 'earning');
  const deductionLines = lines.filter((line) => line.kind === 'deduction');
  const muted = dark ? 'text-on-navy-muted' : 'text-muted-foreground';
  const strong = dark ? 'text-on-navy' : 'text-foreground';

  const Row = ({ line }: { line: PayslipLine }) => (
    <li className="flex items-start justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <p className={cn('text-small', strong)}>{line.label}</p>
        {(explain || dark) && line.quantity !== null && line.unit_piasters !== null && (
          <p className={cn('text-caption font-normal tabular-nums', muted)}>
            {line.quantity} × {formatPiasters(line.unit_piasters)}
          </p>
        )}
        {line.note && <p className={cn('text-caption font-normal', muted)}>{line.note}</p>}
      </div>
      <span className={cn('text-small font-bold tabular-nums whitespace-nowrap', strong, line.kind === 'deduction' && !dark && 'text-danger-strong')}>
        {line.kind === 'deduction' ? '−' : ''}
        {formatPiasters(line.amount_piasters)}
      </span>
    </li>
  );

  return (
    <div className={cn('text-small', dark ? 'divide-on-navy/15' : 'divide-border')}>
      <ul className={cn('divide-y', dark ? 'divide-on-navy/15' : 'divide-border')}>
        {earnings.map((line, index) => (
          <Row key={`${line.code}-${index}`} line={line} />
        ))}
      </ul>
      {deductionLines.length > 0 && (
        <>
          <p className={cn('mt-3 mb-1 text-caption', muted)}>الخصومات</p>
          <ul className={cn('divide-y', dark ? 'divide-on-navy/15' : 'divide-border')}>
            {deductionLines.map((line, index) => (
              <Row key={`${line.code}-${index}`} line={line} />
            ))}
          </ul>
        </>
      )}
      <dl className={cn('mt-3 border-t pt-3 space-y-1', dark ? 'border-on-navy/15' : 'border-border')}>
        <div className={cn('flex justify-between text-caption font-normal', muted)}>
          <dt>الإجمالي</dt>
          <dd className="tabular-nums">{formatPiasters(gross)}</dd>
        </div>
        {deductions > 0 && (
          <div className={cn('flex justify-between text-caption font-normal', muted)}>
            <dt>إجمالي الخصومات</dt>
            <dd className="tabular-nums">−{formatPiasters(deductions)}</dd>
          </div>
        )}
        <div className={cn('flex justify-between text-body font-bold', strong)}>
          <dt>الصافي</dt>
          <dd className="tabular-nums">{formatPiasters(net)}</dd>
        </div>
      </dl>
    </div>
  );
}
