'use client';

import { useEffect, useState } from 'react';
import { formatDate, timeAgo } from '@/lib/utils';

/**
 * A date rendered in the browser only. A relative time depends on the clock and a date on the
 * time zone, so a server-rendered value can differ at hydration ("الآن" against "منذ دقيقة") and
 * React then re-renders the whole boundary. The server sends an empty <time>; the browser fills it.
 */
export function ClientTime({ iso, format = 'ago', className }: { iso: string; format?: 'ago' | 'date'; className?: string }) {
  const [text, setText] = useState('');
  useEffect(() => {
    setText(format === 'ago' ? timeAgo(iso) : formatDate(iso));
  }, [iso, format]);
  return (
    <time dateTime={iso} className={className}>
      {text}
    </time>
  );
}
