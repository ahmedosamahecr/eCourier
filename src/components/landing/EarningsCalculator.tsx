'use client';

import { useId, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import type { CalculatorSettings } from '@/types';
import { calculateWeeklyEarnings } from '@/lib/calculator';
import { cn, formatCurrency, formatNumber } from '@/lib/utils';
import { DURATION, EASE_OUT } from '@/lib/motion';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Alert } from '@/components/ui/Alert';
import { Reveal } from '@/components/ui/Primitives';

/** Weekly earnings calculator. Accents use the action color, so on vendor pages they follow the vendor. */
export function EarningsCalculator({ settings }: { settings: CalculatorSettings }) {
  const [shiftsPerDay, setShiftsPerDay] = useState(2);
  const [daysPerWeek, setDaysPerWeek] = useState(5);

  const result = useMemo(() => calculateWeeklyEarnings(shiftsPerDay, daysPerWeek, settings), [shiftsPerDay, daysPerWeek, settings]);
  const totalShifts = shiftsPerDay * daysPerWeek;
  const monthly = result.totalWeekly * 4;

  const breakdown = [
    {
      label: 'الأساسي',
      value: result.baseSalary,
      bar: 'bg-on-navy-muted',
      note: `${totalShifts} شيفت × ${formatCurrency(settings.base_shift_rate)}`,
    },
    {
      label: 'عمولة الطلبات',
      value: result.orderBonus,
      bar: 'bg-primary',
      note: `${totalShifts} شيفت × ${settings.avg_orders_per_shift} طلب × ${formatCurrency(settings.per_order_bonus)}`,
    },
    {
      label: 'بونص الذروة',
      value: result.peakBonus,
      bar: 'bg-teal-bright',
      note: `${daysPerWeek} أيام × ${formatCurrency(settings.peak_hour_bonus)}`,
    },
  ];

  return (
    <Reveal className="max-w-5xl mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-2 rounded-lg border bg-card shadow-lg overflow-hidden">
        {/* Controls */}
        <div className="p-6 sm:p-10">
          <div className="space-y-8">
            <SliderField
              label="عدد الشيفتات في اليوم"
              value={shiftsPerDay}
              min={1}
              max={3}
              onChange={setShiftsPerDay}
              format={(v) => (v === 1 ? 'شيفت واحد' : v === 2 ? 'شيفتان' : `${v} شيفتات`)}
            />
            <SliderField
              label="عدد أيام العمل في الأسبوع"
              value={daysPerWeek}
              min={3}
              max={6}
              onChange={setDaysPerWeek}
              format={(v) => `${v} أيام`}
            />
          </div>

          <Alert tone="neutral" compact className="mt-8">
            أرقام تقديرية بافتراض متوسط <strong className="font-semibold text-foreground">{settings.avg_orders_per_shift} طلب</strong> في
            الشيفت وبونص ذروة يومي{' '}
            <strong className="font-semibold text-foreground">{formatCurrency(settings.peak_hour_bonus)}</strong>. الدخل الفعلي يعتمد على
            الطلبات المنفذة.
          </Alert>
        </div>

        {/* Result */}
        <div className="relative p-6 sm:p-10 bg-navy text-on-navy overflow-hidden">
          <div className="absolute -bottom-20 -start-20 size-64 rounded-full blur-3xl bg-primary/30" aria-hidden />
          <div className="relative">
            <p className="text-small text-on-navy-muted mb-2">دخلك الأسبوعي المتوقع</p>
            <p className="text-display tracking-tight tabular-nums">
              <AnimatedNumber value={result.totalWeekly} format={formatCurrency} duration={0.7} />
            </p>
            <p className="mt-3 text-small text-on-navy-muted">
              ≈ <AnimatedNumber value={monthly} format={formatNumber} duration={0.7} className="font-bold text-on-navy" /> ج.م شهريًا ·{' '}
              <span className="tabular-nums">{totalShifts}</span> شيفت في الأسبوع
            </p>

            <dl className="mt-8 space-y-4">
              {breakdown.map((b, i) => {
                const pct = result.totalWeekly > 0 ? (b.value / result.totalWeekly) * 100 : 0;
                return (
                  <div key={b.label}>
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div>
                        <dt className="text-small font-semibold">{b.label}</dt>
                        <dd className="text-caption font-normal text-on-navy-subtle tabular-nums">{b.note}</dd>
                      </div>
                      <dd className="text-small font-bold tabular-nums whitespace-nowrap">
                        <AnimatedNumber value={b.value} format={formatCurrency} duration={0.6} />
                      </dd>
                    </div>
                    <div className="h-2 rounded-full bg-on-navy/10 overflow-hidden">
                      <motion.div
                        className={cn('h-full rounded-full', b.bar)}
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.7, delay: i * 0.05, ease: EASE_OUT }}
                      />
                    </div>
                  </div>
                );
              })}
            </dl>
          </div>
        </div>
      </div>
    </Reveal>
  );
}

function SliderField({
  label,
  value,
  min,
  max,
  onChange,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  format: (v: number) => string;
}) {
  const id = useId();
  const pct = ((value - min) / (max - min)) * 100;
  const stops = Array.from({ length: max - min + 1 }, (_, i) => min + i);

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-4">
        <label htmlFor={id} className="text-small font-semibold">
          {label}
        </label>
        <motion.span
          key={value}
          initial={{ scale: 0.9, opacity: 0.6 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: DURATION.base }}
          className="inline-flex h-8 items-center rounded-full px-3 text-small font-bold tabular-nums bg-primary-soft text-primary-strong"
        >
          {format(value)}
        </motion.span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="range"
        style={{ '--range-pct': `${pct}%` } as React.CSSProperties}
        aria-valuetext={format(value)}
      />
      {/* 44px tap targets whose centers line up with the slider's end positions. */}
      <div className="flex justify-between mt-1">
        {stops.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onChange(s)}
            className={cn(
              '-mx-3 size-11 rounded-full text-caption tabular-nums transition-colors duration-150',
              s === value ? 'font-bold text-foreground' : 'font-normal text-muted-foreground hover:text-foreground'
            )}
            aria-label={format(s)}
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
