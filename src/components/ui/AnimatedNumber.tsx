'use client';

import { useEffect, useRef } from 'react';
import { animate, useInView, useReducedMotion } from 'framer-motion';
import { cn, formatNumber } from '@/lib/utils';
import { EASE_OUT } from '@/lib/motion';

/**
 * Counts up to `value` the first time it scrolls into view, then tweens between values on change.
 * Writes straight to the DOM so a running count never re-renders the surrounding tree.
 * Server and first client render both output the start value, so hydration always matches.
 */
export function AnimatedNumber({
  value,
  format = formatNumber,
  duration = 1.1,
  className,
  delay = 0,
}: {
  value: number;
  format?: (n: number) => string;
  duration?: number;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '0px 0px -8% 0px' });
  const reduceMotion = useReducedMotion();
  const current = useRef(0);
  const started = useRef(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    if (reduceMotion) {
      current.current = value;
      started.current = true;
      node.textContent = format(value);
      return;
    }
    if (!inView) return;

    const from = started.current ? current.current : 0;
    started.current = true;

    const controls = animate(from, value, {
      duration: from === value ? 0 : duration,
      delay: from === 0 ? delay : 0,
      ease: EASE_OUT,
      onUpdate: (v) => {
        current.current = v;
        node.textContent = format(v);
      },
    });
    return () => controls.stop();
  }, [inView, value, duration, delay, format, reduceMotion]);

  return (
    <span ref={ref} className={cn('tabular-nums', className)} aria-label={format(value)}>
      {format(0)}
    </span>
  );
}
