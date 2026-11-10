import { cn } from '@/lib/utils';
import { STATUS_META, SUBSCRIPTION_META } from '@/lib/constants';
import type { SubscriptionStatus, ApplicantStatus } from '@/types';

export function StatusDot({ status, className }: { status: ApplicantStatus; className?: string }) {
  return <span aria-hidden className={cn('inline-block size-2 rounded-full shrink-0', STATUS_META[status].dot, className)} />;
}

/** Application status pill with text and a dot, so state is not conveyed by color alone. */
export function ApplicantStatusBadge({
  status,
  size = 'md',
  className,
}: {
  status: ApplicantStatus;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const meta = STATUS_META[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full text-caption whitespace-nowrap',
        size === 'sm' ? 'h-6 px-2' : 'h-7 px-3',
        meta.soft,
        meta.text,
        className
      )}
    >
      <StatusDot status={status} className={size === 'sm' ? 'size-1.5' : undefined} />
      {meta.label}
    </span>
  );
}

export function SubscriptionBadge({ status, className }: { status: SubscriptionStatus; className?: string }) {
  const meta = SUBSCRIPTION_META[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 h-7 rounded-full px-3 text-caption whitespace-nowrap',
        meta.soft,
        meta.text,
        className
      )}
    >
      <span aria-hidden className={cn('size-2 rounded-full', meta.dot)} />
      {meta.label}
    </span>
  );
}

/** Neutral chip for metadata (zone, vehicle, counts). */
export function Chip({
  children,
  className,
  tone = 'neutral',
}: {
  children: React.ReactNode;
  className?: string;
  tone?: 'neutral' | 'brand' | 'outline';
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 h-6 rounded-xs px-2 text-caption font-medium whitespace-nowrap',
        tone === 'neutral' && 'bg-muted text-muted-foreground',
        tone === 'brand' && 'bg-brand-soft text-brand-strong',
        tone === 'outline' && 'border border-border-strong bg-card text-muted-foreground',
        className
      )}
    >
      {children}
    </span>
  );
}

/** Trust badge: verification in teal, ratings and counts in neutral. */
export function TrustBadge({
  icon,
  children,
  tone = 'teal',
  className,
}: {
  icon?: React.ReactNode;
  children: React.ReactNode;
  tone?: 'teal' | 'neutral';
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 h-6 rounded-full px-2 text-caption whitespace-nowrap tabular-nums',
        tone === 'teal' ? 'bg-teal-soft text-teal-strong' : 'bg-muted text-muted-foreground',
        className
      )}
    >
      {icon}
      {children}
    </span>
  );
}
