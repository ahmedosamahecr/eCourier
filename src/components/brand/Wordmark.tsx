import { cn } from '@/lib/utils';

const SIZES = {
  sm: 'text-[1.125rem]',
  md: 'text-[1.375rem]',
  lg: 'text-[1.75rem]',
  xl: 'text-[2.75rem]',
} as const;

/**
 * eCourier primary wordmark (Brand Guidelines v2.5 §01–02): pure typography, no icon.
 * The `e` is always Electric Orange; `Courier` is Deep Navy on light surfaces and white on dark ones.
 * Never recolor the `e`, add icons, badges or speed lines, or skew, stretch or rotate it, and keep
 * clear space of at least the cap height of the `C` (about 0.7em) on every side.
 */
export function Wordmark({
  surface = 'light',
  size = 'md',
  className,
}: {
  surface?: 'light' | 'dark';
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span
      lang="en"
      dir="ltr"
      translate="no"
      className={cn('inline-block font-extrabold leading-none tracking-[-0.03em] select-none', SIZES[size], className)}
    >
      <span className="text-brand">e</span>
      <span className={surface === 'dark' ? 'text-white' : 'text-navy'}>Courier</span>
    </span>
  );
}
