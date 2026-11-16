'use client';

import * as React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Package } from 'lucide-react';
import { avatarColor, cn, contrastText, initials, type AvatarTone } from '@/lib/utils';
import { DURATION, EASE_OUT, springSnappy } from '@/lib/motion';
import { Pattern } from './Pattern';

// ============================================================
// Avatar — initials on a deterministic brand tint
// ============================================================
export function Avatar({
  name,
  size = 'md',
  className,
  color,
}: {
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  /** Override with a vendor theme color. */
  color?: string;
}) {
  const tone = avatarColor(name);
  const toneClasses: Record<AvatarTone, string> = {
    info: 'bg-info-soft text-info-strong',
    teal: 'bg-teal-soft text-teal-strong',
    brand: 'bg-brand-soft text-brand-strong',
    warning: 'bg-warning-soft text-warning-strong',
    success: 'bg-success-soft text-success-strong',
    neutral: 'bg-muted text-foreground',
  };
  const sizes = {
    xs: 'size-6 text-caption',
    sm: 'size-8 text-caption',
    md: 'size-9 text-caption',
    lg: 'size-12 text-small',
    xl: 'size-16 text-h3',
  };
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex items-center justify-center rounded-full font-bold leading-none shrink-0 select-none',
        !color && toneClasses[tone],
        sizes[size],
        className
      )}
      style={color ? { backgroundColor: color, color: contrastText(color) } : undefined}
    >
      {initials(name)}
    </span>
  );
}

// ============================================================
// Page header — title, description, actions
// ============================================================
export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  className,
}: {
  title: React.ReactNode;
  description?: string;
  eyebrow?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn('flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8', className)}>
      <div>
        {eyebrow && <p className="text-caption text-primary-strong mb-2">{eyebrow}</p>}
        <h1 className="text-h2 lg:text-h1">{title}</h1>
        {description && <p className="text-small text-muted-foreground mt-2 max-w-xl">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </header>
  );
}

// ============================================================
// Segmented control — animated active indicator
// ============================================================
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  className,
  size = 'md',
  ariaLabel,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode; count?: number }[];
  className?: string;
  size?: 'sm' | 'md';
  ariaLabel?: string;
}) {
  const layoutId = React.useId();
  return (
    <div role="tablist" aria-label={ariaLabel} className={cn('inline-flex items-center gap-1 rounded-sm bg-muted p-1', className)}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              'relative rounded-xs font-semibold whitespace-nowrap transition-colors duration-150',
              size === 'sm' ? 'h-8 px-3 text-caption' : 'h-9 px-4 text-small',
              active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {active && (
              <motion.span layoutId={layoutId} className="absolute inset-0 rounded-xs bg-card shadow-sm" transition={springSnappy} />
            )}
            <span className="relative z-10 inline-flex items-center gap-2">
              {opt.label}
              {typeof opt.count === 'number' && (
                <span
                  className={cn(
                    'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-caption tabular-nums',
                    active ? 'bg-primary-soft text-primary-strong' : 'bg-muted text-foreground'
                  )}
                >
                  {opt.count}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ============================================================
// Empty state with an optional low-contrast parcel pattern
// ============================================================
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  compact = false,
  pattern = false,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
  compact?: boolean;
  pattern?: 'parcel' | false;
}) {
  return (
    <div
      className={cn(
        'relative overflow-hidden flex flex-col items-center justify-center text-center rounded-md border border-dashed border-border-strong bg-subtle',
        compact ? 'p-6' : 'p-10',
        className
      )}
    >
      {pattern === 'parcel' && <Pattern name="parcel" fade="radial" className="text-navy/[0.06]" />}
      <div className="relative size-12 rounded-sm bg-card text-muted-foreground shadow-xs flex items-center justify-center mb-3">
        {icon ?? <Package size={20} />}
      </div>
      <p className="relative text-body font-semibold">{title}</p>
      {description && <p className="relative text-small text-muted-foreground mt-1 max-w-xs">{description}</p>}
      {action && <div className="relative mt-4">{action}</div>}
    </div>
  );
}

// ============================================================
// Skeleton
// ============================================================
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('skeleton rounded-sm', className)} />;
}

// ============================================================
// Reveal — enters when scrolled into view (landing pages)
// ============================================================
export function Reveal({
  children,
  delay = 0,
  y = 18,
  className,
  once = true,
}: {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  className?: string;
  once?: boolean;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once, margin: '0px 0px -10% 0px' }}
      transition={{ duration: DURATION.slow, delay, ease: EASE_OUT }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

// ============================================================
// Progress bar — animated width
// ============================================================
export function ProgressBar({
  value,
  color,
  className,
  trackClassName,
  delay = 0,
}: {
  /** 0–100 */
  value: number;
  color?: string;
  className?: string;
  trackClassName?: string;
  delay?: number;
}) {
  return (
    <div className={cn('h-2 w-full rounded-full bg-muted overflow-hidden', trackClassName)}>
      <motion.div
        className={cn('h-full rounded-full bg-primary', className)}
        style={color ? { backgroundColor: color } : undefined}
        initial={{ width: 0 }}
        animate={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        transition={{ duration: 0.9, delay, ease: EASE_OUT }}
      />
    </div>
  );
}
