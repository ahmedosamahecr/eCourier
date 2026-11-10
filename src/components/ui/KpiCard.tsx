'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { fadeUp } from '@/lib/motion';
import { AnimatedNumber } from './AnimatedNumber';

export type KpiTone = 'navy' | 'brand' | 'info' | 'warning' | 'urgent' | 'teal' | 'success' | 'danger' | 'neutral';

const tones: Record<KpiTone, string> = {
  navy: 'bg-navy text-on-navy',
  brand: 'bg-brand-soft text-brand-strong',
  info: 'bg-info-soft text-info-strong',
  warning: 'bg-warning-soft text-warning-strong',
  urgent: 'bg-urgent-soft text-urgent-strong',
  teal: 'bg-teal-soft text-teal-strong',
  success: 'bg-success-soft text-success-strong',
  danger: 'bg-danger-soft text-danger-strong',
  neutral: 'bg-muted text-muted-foreground',
};

/** Brand stat card: label, a large number, and a one-line hint. */
export function KpiCard({
  label,
  value,
  format,
  suffix,
  hint,
  icon,
  tone = 'neutral',
  className,
}: {
  label: string;
  value: number;
  format?: (n: number) => string;
  suffix?: string;
  hint?: string;
  icon?: React.ReactNode;
  tone?: KpiTone;
  className?: string;
}) {
  return (
    <motion.div
      variants={fadeUp}
      whileHover={{ y: -2 }}
      transition={{ type: 'spring', stiffness: 320, damping: 26 }}
      className={cn(
        'group relative overflow-hidden rounded-md border bg-card p-5 shadow-sm transition-shadow duration-200 ease-out hover:shadow-md',
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-small font-medium text-muted-foreground">{label}</p>
        {icon && (
          <div
            className={cn(
              'size-10 rounded-sm flex items-center justify-center shrink-0 transition-transform duration-200 ease-out group-hover:scale-105',
              tones[tone]
            )}
          >
            {icon}
          </div>
        )}
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <AnimatedNumber value={value} format={format} className="text-h1 tracking-tight" />
        {suffix && <span className="text-small font-medium text-muted-foreground">{suffix}</span>}
      </div>
      {hint && <p className="mt-1 text-caption font-normal text-muted-foreground">{hint}</p>}
    </motion.div>
  );
}

/** Wraps KPI cards to stagger their entrance. */
export function KpiGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07 } } }}
      className={cn('grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4', className)}
    >
      {children}
    </motion.div>
  );
}
