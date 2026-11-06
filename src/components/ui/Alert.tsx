import * as React from 'react';
import { AlertCircle, BadgeCheck, CheckCircle2, Info, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

export type AlertTone = 'success' | 'warning' | 'danger' | 'info' | 'urgent' | 'teal' | 'neutral';

const TONES: Record<AlertTone, { box: string; icon: React.ReactNode }> = {
  success: { box: 'border-success/30 bg-success-soft text-success-strong', icon: <CheckCircle2 size={18} /> },
  warning: { box: 'border-warning/40 bg-warning-soft text-warning-strong', icon: <TriangleAlert size={18} /> },
  danger: { box: 'border-danger/30 bg-danger-soft text-danger-strong', icon: <AlertCircle size={18} /> },
  info: { box: 'border-info/30 bg-info-soft text-info-strong', icon: <Info size={18} /> },
  urgent: { box: 'border-urgent/30 bg-urgent-soft text-urgent-strong', icon: <TriangleAlert size={18} /> },
  teal: { box: 'border-teal/30 bg-teal-soft text-teal-strong', icon: <BadgeCheck size={18} /> },
  neutral: { box: 'border-border bg-subtle text-muted-foreground', icon: <Info size={18} /> },
};

/**
 * Sekka feedback alert: a tinted box with an icon, an optional title, text and action.
 * Every tone's text passes 4.5:1 on its own fill.
 */
export function Alert({
  tone = 'info',
  title,
  children,
  icon,
  action,
  compact = false,
  role,
  className,
}: {
  tone?: AlertTone;
  title?: React.ReactNode;
  children?: React.ReactNode;
  /** Replaces the tone's default icon; pass null to hide it. */
  icon?: React.ReactNode | null;
  action?: React.ReactNode;
  compact?: boolean;
  role?: 'alert' | 'status';
  className?: string;
}) {
  const t = TONES[tone];
  const shownIcon = icon === undefined ? t.icon : icon;
  return (
    <div
      role={role}
      className={cn('flex items-start gap-3 rounded-md border', compact ? 'p-3' : 'p-4', t.box, className)}
    >
      {shownIcon && (
        <span className={cn('flex shrink-0 items-center', compact ? 'h-[1.35em] text-caption' : 'h-[1.55em] text-small')} aria-hidden>
          {shownIcon}
        </span>
      )}
      <div className={cn('min-w-0 flex-1', compact ? 'text-caption font-medium' : 'text-small')}>
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(title && 'mt-1')}>{children}</div>}
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
}
