'use client';

import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatPiasters } from '@/lib/money';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Avatar } from '@/components/ui/Primitives';
import { KpiCard } from '@/components/ui/KpiCard';
import { TH } from './table-styles';

/**
 * Shared pieces of the console's list screens (design.md §5.3): list state lives in the URL, so
 * every filter, sort and page is shareable and survives a refresh. Styling follows the table markup
 * the panel already used (thead bg-subtle, text-caption, hover:bg-accent/50).
 *
 * The table class names live in `table-styles.ts`; Server Components must import them from there.
 */

export { TD, TH, THEAD_ROW, TR } from './table-styles';

/** Read and update URL search params; any change other than `page` returns to page 1. */
export function useQueryParams() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const set = useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === '' || value === 'all') next.delete(key);
        else next.set(key, value);
      }
      if (!('page' in updates)) next.delete('page');
      const query = next.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [params, pathname, router]
  );
  return { get: (key: string) => params.get(key) ?? '', set };
}

export function SortHeader({ label, sortKey, current, dir, className }: { label: string; sortKey: string; current: string; dir: 'asc' | 'desc'; className?: string }) {
  const { set } = useQueryParams();
  const active = current === sortKey;
  const Icon = !active ? ArrowUpDown : dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th className={cn(TH, className)} aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={() => set({ sort: sortKey, dir: active && dir === 'desc' ? 'asc' : active ? 'desc' : sortKey === 'trial_end' ? 'asc' : 'desc' })}
        className={cn('inline-flex items-center gap-1 rounded-xs hover:text-foreground', active && 'text-foreground')}
      >
        {label}
        <Icon size={12} aria-hidden />
      </button>
    </th>
  );
}

/** Search box bound to ?q=, debounced; `/` anywhere on the page focuses it. */
export function SearchBox({ placeholder, className }: { placeholder: string; className?: string }) {
  const { get, set } = useQueryParams();
  const [value, setValue] = useState(get('q'));
  const ref = useRef<HTMLInputElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const timer = window.setTimeout(() => set({ q: value.trim() || null }), 300);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.key === '/' && target && !['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className={cn('relative', className)}>
      <Search size={16} aria-hidden className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
      <Input ref={ref} value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="ps-10" />
      <kbd className="hidden sm:inline-flex absolute end-3 top-1/2 -translate-y-1/2 h-5 items-center rounded-xs border px-1.5 text-[10px] text-muted-foreground">/</kbd>
    </div>
  );
}

export function Pagination({ page, pages, total, pageSize }: { page: number; pages: number; total: number; pageSize: number }) {
  const { set } = useQueryParams();
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 border-t text-caption text-muted-foreground">
      <span className="tabular-nums">
        {from}–{to} من {total}
      </span>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => set({ page: String(page - 1) })} aria-label="الصفحة السابقة">
          <ChevronRight size={16} />
        </Button>
        <span className="tabular-nums px-2">
          {page} / {pages}
        </span>
        <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => set({ page: String(page + 1) })} aria-label="الصفحة التالية">
          <ChevronLeft size={16} />
        </Button>
      </div>
    </div>
  );
}

export function TenantLogo({ name, logoUrl, color, size = 'md' }: { name: string; logoUrl: string | null | undefined; color?: string; size?: 'sm' | 'md' | 'lg' }) {
  const box = size === 'lg' ? 'size-14' : size === 'sm' ? 'size-8' : 'size-10';
  if (logoUrl) {
    return (
      // A dynamic same-origin route without a Next image loader.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={logoUrl} alt={name} className={cn(box, 'shrink-0 rounded-sm border bg-card object-contain p-0.5')} />
    );
  }
  return <Avatar name={name} color={color} size={size === 'lg' ? 'lg' : 'md'} className={size === 'sm' ? 'size-8' : undefined} />;
}

/**
 * KpiCard for piaster amounts. A Server Component cannot pass a `format` function to a client
 * component (props must be serializable), so the money formatter is bound here, on the client side.
 */
export function MoneyKpiCard(props: Omit<ComponentProps<typeof KpiCard>, 'format'>) {
  return <KpiCard {...props} format={formatPiasters} />;
}

/** Days left as a short phrase with urgency color. */
export function DaysLeft({ days }: { days: number | null }) {
  if (days === null) return <span className="text-muted-foreground">—</span>;
  const tone = days < 0 ? 'text-danger-strong' : days <= 7 ? 'text-warning-strong font-semibold' : 'text-muted-foreground';
  return <span className={cn('tabular-nums', tone)}>{days > 0 ? `بعد ${days} يوم` : days === 0 ? 'اليوم' : `منذ ${Math.abs(days)} يوم`}</span>;
}
