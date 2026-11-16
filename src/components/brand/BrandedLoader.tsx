import { Logo } from './Logo';
import { cn } from '@/lib/utils';

export function BrandedLoader({
  label = 'جارٍ التحميل',
  announce = true,
  compact = false,
  className,
}: {
  label?: string;
  announce?: boolean;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      data-brand-loader
      role={announce ? 'status' : undefined}
      aria-live={announce ? 'polite' : undefined}
      aria-hidden={announce ? undefined : true}
      className={cn('flex flex-col items-center justify-center gap-3 text-center', compact ? 'py-3' : 'min-h-[40vh] py-12', className)}
    >
      <span className="motion-safe:animate-pulse">
        <Logo variant="icon" size={compact ? 'md' : 'xl'} decorative />
      </span>
      <span className={cn('text-muted-foreground', compact ? 'text-caption' : 'text-small')}>{label}</span>
    </div>
  );
}
