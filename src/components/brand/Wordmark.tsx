import { Logo } from './Logo';

/** Compatibility adapter for existing call sites while they migrate to the canonical Logo API. */
export function Wordmark({
  surface = 'light',
  size = 'md',
  className,
}: {
  surface?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  return (
    <Logo
      variant="horizontal"
      tone={surface === 'dark' ? 'reversed' : 'color'}
      size={size}
      className={className}
    />
  );
}
