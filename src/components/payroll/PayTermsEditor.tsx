'use client';

import { useMemo } from 'react';
import { Moon, Sun } from 'lucide-react';
import type { PayTerms } from '@/types';
import { cn } from '@/lib/utils';
import { formatPiasters, piastersToInput } from '@/lib/money';
import { DEFAULT_PAY_TERMS, previewTerms } from '@/lib/payroll/engine';
import { readPayTerms, type FieldError as RuleError } from '@/lib/payroll/rules';
import { Field, Input } from '@/components/ui/Input';
import { Switch } from '@/components/ui/Switch';

/** What the editor holds while typing: pounds as text, so "50" and "50.5" stay as typed. */
export interface PayTermsFormValues {
  daily: string;
  dayOrder: string;
  nightEnabled: boolean;
  nightOrder: string;
  windowStart: string;
  windowEnd: string;
}

export function termsToForm(terms: PayTerms | null | undefined): PayTermsFormValues {
  const source = terms ?? DEFAULT_PAY_TERMS;
  return {
    daily: piastersToInput(source.daily_piasters),
    dayOrder: piastersToInput(source.day_order_piasters),
    nightEnabled: source.night_enabled,
    nightOrder: piastersToInput(source.night_order_piasters),
    windowStart: source.day_window_start,
    windowEnd: source.day_window_end,
  };
}

/** The API shape of the form values (strings are parsed by the shared rules on both sides). */
export function formToTermsBody(values: PayTermsFormValues) {
  return {
    daily_piasters: values.daily,
    day_order_piasters: values.dayOrder,
    night_enabled: values.nightEnabled,
    night_order_piasters: values.nightOrder,
    day_window_start: values.windowStart,
    day_window_end: values.windowEnd,
  };
}

/** Validates like the server and returns the terms, or the first field error. */
export function parseTermsForm(values: PayTermsFormValues, prefix = 'terms'): { terms: PayTerms; error: null } | { terms: null; error: RuleError } {
  const read = readPayTerms(formToTermsBody(values), prefix);
  return read.ok ? { terms: read.value, error: null } : { terms: null, error: read.error };
}

/** A typical week for the preview: 6 worked days, 60 day orders and 20 night orders. */
const SAMPLE = { worked_days: 6, day_orders: 60, night_orders: 20 };

export function PayTermsEditor({
  values,
  onChange,
  errors = {},
  disabled = false,
  idPrefix = 'terms',
}: {
  values: PayTermsFormValues;
  onChange: (next: PayTermsFormValues) => void;
  /** Errors keyed by the rule field names ("terms.daily_piasters" → shown under the daily input). */
  errors?: Record<string, string>;
  disabled?: boolean;
  idPrefix?: string;
}) {
  const set = <K extends keyof PayTermsFormValues>(key: K, value: PayTermsFormValues[K]) => onChange({ ...values, [key]: value });
  const error = (name: string) => errors[`${idPrefix}.${name}`];

  const parsed = useMemo(() => parseTermsForm(values, idPrefix), [values, idPrefix]);
  const preview = useMemo(() => (parsed.terms ? previewTerms(parsed.terms, SAMPLE) : null), [parsed]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="الأجر اليومي" hint="يُدفع عن كل يوم فيه طلبات. اتركه فارغًا للعمولة فقط." error={error('daily_piasters')}>
          {(a11y) => <AmountInput {...a11y} value={values.daily} onChange={(v) => set('daily', v)} disabled={disabled} />}
        </Field>
        <Field label="عمولة الطلب النهاري" required error={error('day_order_piasters')}>
          {(a11y) => <AmountInput {...a11y} value={values.dayOrder} onChange={(v) => set('dayOrder', v)} disabled={disabled} />}
        </Field>
      </div>

      <div className="rounded-md border bg-subtle p-4 space-y-4">
        <Switch
          checked={values.nightEnabled}
          onCheckedChange={(checked) => set('nightEnabled', checked)}
          label={
            <span className="inline-flex items-center gap-2">
              <Moon size={16} className="text-navy" /> عمولة مختلفة للطلبات الليلية
            </span>
          }
        />
        {values.nightEnabled && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="عمولة الطلب الليلي" required error={error('night_order_piasters')}>
              {(a11y) => <AmountInput {...a11y} value={values.nightOrder} onChange={(v) => set('nightOrder', v)} disabled={disabled} />}
            </Field>
            <Field label="الفترة النهارية من" error={error('day_window_start')}>
              {(a11y) => <Input {...a11y} type="time" dir="ltr" value={values.windowStart} onChange={(e) => set('windowStart', e.target.value)} disabled={disabled} />}
            </Field>
            <Field label="إلى" error={error('day_window_end')}>
              {(a11y) => <Input {...a11y} type="time" dir="ltr" value={values.windowEnd} onChange={(e) => set('windowEnd', e.target.value)} disabled={disabled} />}
            </Field>
          </div>
        )}
        <p className="text-caption font-normal text-muted-foreground inline-flex items-center gap-1">
          <Sun size={14} /> الطلبات بين {values.windowStart} و{values.windowEnd} نهارية، وما عداها ليلية.
        </p>
      </div>

      {/* Live preview from the engine itself, so it can never disagree with a real payslip. */}
      <div className={cn('rounded-md p-4 text-small', preview ? 'bg-navy text-on-navy' : 'border border-dashed border-control text-muted-foreground')}>
        {preview ? (
          <>
            <p className="text-caption text-on-navy-muted mb-1">مثال: {SAMPLE.worked_days} أيام عمل · {SAMPLE.day_orders} طلب نهاري · {SAMPLE.night_orders} طلب ليلي</p>
            <p className="text-h2 font-extrabold tabular-nums">{formatPiasters(preview.net_piasters)}</p>
            <ul className="mt-2 space-y-1 text-caption font-normal text-on-navy-muted">
              {preview.lines.map((line) => (
                <li key={line.code} className="flex items-center justify-between gap-3">
                  <span>
                    {line.label}
                    {line.quantity !== null && line.unit_piasters !== null && (
                      <span className="tabular-nums"> · {line.quantity} × {formatPiasters(line.unit_piasters)}</span>
                    )}
                  </span>
                  <span className="tabular-nums text-on-navy">{formatPiasters(line.amount_piasters)}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>اكتب الأجر اليومي أو عمولة الطلب لتظهر معاينة الأسبوع هنا.</p>
        )}
      </div>
    </div>
  );
}

/** A pounds input with "ج.م" at its end; parses on save, so the text stays as typed. */
export function AmountInput({
  value,
  onChange,
  className,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & { value: string; onChange: (value: string) => void }) {
  // LTR wrapper so the suffix sits at the physical right, after the digits, in an RTL page.
  return (
    <div className="relative" dir="ltr">
      <Input {...props} inputMode="decimal" dir="ltr" value={value} onChange={(e) => onChange(e.target.value)} className={cn('pe-14 tabular-nums', className)} placeholder="0" />
      <span className="absolute end-4 top-1/2 -translate-y-1/2 text-caption font-normal text-muted-foreground pointer-events-none">ج.م</span>
    </div>
  );
}
