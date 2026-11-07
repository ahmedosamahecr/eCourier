import Link from 'next/link';
import type { PlatformAuditEvent } from '@/types';
import { formatDate, timeAgo } from '@/lib/utils';
import { AUDIT_ACTION_LABELS } from '@/lib/platform/audit';
import { EmptyState } from '@/components/ui/Primitives';

function describe(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'نعم' : 'لا';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/**
 * Audit events, newest first (screens.md §3b, §2): what happened, who did it, when, why, and the
 * before/after of what changed. Server-renderable; `companyNames` adds a tenant link per event.
 */
export function AuditList({ events, companyNames }: { events: PlatformAuditEvent[]; companyNames?: Record<string, string> }) {
  if (events.length === 0) return <EmptyState compact className="m-4" title="لا توجد أحداث بعد" />;
  return (
    <ol className="divide-y">
      {events.map((e) => {
        const changes = Object.entries(e.details).filter(([, v]) => typeof v === 'object' && v !== null && 'before' in (v as object));
        return (
          <li key={e.id} className="px-6 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-small">
                <span className="inline-flex h-5 items-center rounded-full bg-muted px-2 text-caption me-2">{AUDIT_ACTION_LABELS[e.action] ?? e.action}</span>
                {e.summary}
              </p>
              <time dateTime={e.at} title={formatDate(e.at)} className="text-caption text-muted-foreground tabular-nums">
                {timeAgo(e.at)}
              </time>
            </div>
            <p className="mt-1 text-caption text-muted-foreground">
              بواسطة <bdi dir="ltr">{e.actor_label}</bdi>
              {e.reason && <> · السبب: {e.reason}</>}
              {companyNames && e.vendor_id && (
                <>
                  {' · '}
                  <Link href={`/admin/tenants/${e.vendor_id}`} className="text-primary-strong hover:underline">
                    {companyNames[e.vendor_id] ?? e.vendor_id}
                  </Link>
                </>
              )}
            </p>
            {changes.length > 0 && (
              <details className="mt-1 text-caption">
                <summary className="cursor-pointer text-muted-foreground">ما الذي تغيّر</summary>
                <ul className="mt-1 space-y-0.5">
                  {changes.map(([field, v]) => {
                    const change = v as { before: unknown; after: unknown };
                    return (
                      <li key={field} dir="ltr" className="text-start font-mono">
                        {field}: {describe(change.before)} → {describe(change.after)}
                      </li>
                    );
                  })}
                </ul>
              </details>
            )}
          </li>
        );
      })}
    </ol>
  );
}
