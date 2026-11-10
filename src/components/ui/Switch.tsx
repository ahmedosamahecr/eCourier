'use client';

import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { springSnappy } from '@/lib/motion';

/** Accessible toggle. The whole row (track + label) is the 44px touch target. */
export function Switch({
  checked,
  onCheckedChange,
  label,
  className,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onCheckedChange(!checked)}
      className={cn('inline-flex min-h-11 items-center gap-2 rounded-sm text-small font-medium text-foreground', className)}
    >
      <span
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 rounded-full border transition-colors duration-150 ease-out',
          checked ? 'border-primary-border bg-primary' : 'border-control bg-muted'
        )}
      >
        <motion.span
          layout
          transition={springSnappy}
          className={cn('absolute top-1 size-4 rounded-full bg-white shadow-sm', checked ? 'start-6' : 'start-1')}
        />
      </span>
      {label}
    </button>
  );
}
