'use client';

import { Input, Select } from '@/components/ui/Input';
import { useQueryParams } from './kit';

export interface FilterSpec {
  key: string;
  label: string;
  options?: { value: string; label: string }[];
  /** A date input instead of a select. */
  date?: boolean;
}

/** URL-bound filter row shared by the billing, staff and activity lists. */
export function ListFilters({ filters, values }: { filters: FilterSpec[]; values: Record<string, string> }) {
  const { set } = useQueryParams();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {filters.map((f) =>
        f.date ? (
          // Two date boxes look identical, so each one carries its visible label.
          <label key={f.key} className="inline-flex items-center gap-2 text-caption font-semibold text-muted-foreground">
            {f.label}
            <Input type="date" dir="ltr" value={values[f.key] ?? ''} onChange={(e) => set({ [f.key]: e.target.value || null })} className="w-40 h-10" />
          </label>
        ) : (
          <Select key={f.key} aria-label={f.label} value={values[f.key] || 'all'} onChange={(e) => set({ [f.key]: e.target.value })} wrapperClassName="w-48">
            <option value="all">{f.label}: الكل</option>
            {f.options?.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        )
      )}
    </div>
  );
}
