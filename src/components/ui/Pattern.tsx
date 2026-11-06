'use client';

import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type PatternName = 'route' | 'dots' | 'grid' | 'chevron' | 'parcel' | 'tape';

const stroke = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** Sekka background patterns, drawn with currentColor so a text color sets their tint. */
const TILES: Record<PatternName, { size: number; transform?: string; content: ReactNode }> = {
  // Route: delivery path
  route: {
    size: 96,
    content: (
      <>
        <path d="M0 72C24 72 24 24 48 24S72 72 96 72" {...stroke} strokeWidth={1.5} strokeDasharray="3 7" />
        <circle cx="48" cy="24" r="3" fill="currentColor" />
      </>
    ),
  },
  // Dots: live tracking
  dots: { size: 16, content: <circle cx="2" cy="2" r="1.5" fill="currentColor" /> },
  // Grid: city map
  grid: { size: 32, content: <path d="M32 0H0V32" {...stroke} strokeWidth={1} /> },
  // Chevron: speed and direction (points to the RTL "forward")
  chevron: { size: 24, content: <path d="M14 7L9 12l5 5" {...stroke} strokeWidth={1.5} /> },
  // Parcel: shipments
  parcel: {
    size: 48,
    content: (
      <>
        <rect x="15" y="17" width="18" height="14" rx="2" {...stroke} strokeWidth={1.25} />
        <path d="M15 22h18M24 17v5" {...stroke} strokeWidth={1.25} />
      </>
    ),
  },
  // Tape: caution and alerts
  tape: { size: 16, transform: 'rotate(45)', content: <rect width="6" height="16" fill="currentColor" /> },
};

const FADES = {
  none: '',
  radial: '[mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]',
  bottom: '[mask-image:linear-gradient(to_bottom,black_20%,transparent)]',
} as const;

/**
 * A decorative background pattern for heroes, cards and empty states.
 * Use one pattern per screen, at low contrast behind text (e.g. className="text-navy/[0.06]").
 * The parent needs `relative` (and usually `overflow-hidden`).
 */
export function Pattern({
  name,
  fade = 'none',
  className,
}: {
  name: PatternName;
  fade?: keyof typeof FADES;
  className?: string;
}) {
  const id = `ec-pattern-${name}-${useId().replace(/:/g, '')}`;
  const tile = TILES[name];
  return (
    <svg aria-hidden focusable="false" className={cn('pointer-events-none absolute inset-0 h-full w-full', FADES[fade], className)}>
      <defs>
        <pattern id={id} width={tile.size} height={tile.size} patternUnits="userSpaceOnUse" patternTransform={tile.transform}>
          {tile.content}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
