'use client';

import { useState } from 'react';
import type { LeadStatus, SiteLead } from '@/lib/site/types';
import { cn } from '@/lib/utils';
import { ClientTime } from '@/components/ui/ClientTime';
import { siteCall } from './api';
import { Select } from '@/components/ui/Input';
import { EmptyState, SegmentedControl } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/Toast';
import { TD, TH, THEAD_ROW, TR } from '../table-styles';

const STATUS_LABELS: Record<LeadStatus, string> = { new: 'جديد', contacted: 'تم التواصل', closed: 'مغلق' };
const STATUS_TONES: Record<LeadStatus, string> = { new: 'bg-primary-soft text-primary-strong', contacted: 'bg-info-soft text-info-strong', closed: 'bg-muted text-muted-foreground' };

/** Request-a-demo submissions from the website (design.md D14), newest first. */
export function LeadsTable({ initial, canEdit }: { initial: SiteLead[]; canEdit: boolean }) {
  const toast = useToast();
  const [leads, setLeads] = useState(initial);
  const [filter, setFilter] = useState<LeadStatus | 'all'>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const shown = filter === 'all' ? leads : leads.filter((lead) => lead.status === filter);
  const count = (status: LeadStatus) => leads.filter((lead) => lead.status === status).length;

  async function change(lead: SiteLead, status: LeadStatus) {
    setBusy(lead.id);
    const result = await siteCall<{ lead: SiteLead }>(`/api/admin/site/leads/${lead.id}`, 'PATCH', { status });
    setBusy(null);
    if (!result.ok) return result.error && toast.error(result.error);
    setLeads((current) => current.map((l) => (l.id === lead.id ? result.data.lead : l)));
    window.dispatchEvent(new Event('ecourier:site-leads-changed'));
  }

  return (
    <div className="rounded-md border bg-card shadow-sm overflow-hidden">
      <div className="p-4 border-b">
        <SegmentedControl
          size="sm"
          ariaLabel="تصفية الطلبات"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'الكل', count: leads.length },
            { value: 'new', label: 'جديد', count: count('new') },
            { value: 'contacted', label: 'تم التواصل', count: count('contacted') },
            { value: 'closed', label: 'مغلق', count: count('closed') },
          ]}
        />
      </div>
      {shown.length === 0 ? (
        <EmptyState pattern="parcel" compact className="m-6" title="لا توجد طلبات" description="تصل الطلبات من نموذج «اطلب عرضًا» في صفحة التواصل." />
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full text-small min-w-[900px]">
            <thead>
              <tr className={THEAD_ROW}>
                <th className={TH}>التاريخ</th>
                <th className={TH}>الشركة والاسم</th>
                <th className={TH}>التواصل</th>
                <th className={TH}>المناديب</th>
                <th className={TH}>الرسالة</th>
                <th className={TH}>الحالة</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((lead) => (
                <tr key={lead.id} className={cn(TR, lead.status === 'new' && 'bg-primary-soft/20')}>
                  <td className={cn(TD, 'whitespace-nowrap')}>
                    <ClientTime iso={lead.created_at} format="date" className="block tabular-nums" />
                    <ClientTime iso={lead.created_at} className="block text-caption text-muted-foreground" />
                  </td>
                  <td className={TD}>
                    <p className="font-semibold">{lead.company}</p>
                    <p className="text-caption text-muted-foreground">{lead.name}</p>
                  </td>
                  <td className={TD}>
                    <a href={`tel:${lead.phone}`} className="block hover:underline">
                      <bdi dir="ltr" className="tabular-nums">
                        {lead.phone}
                      </bdi>
                    </a>
                    {lead.email && (
                      <a href={`mailto:${lead.email}`} className="block text-caption text-muted-foreground hover:underline">
                        <bdi dir="ltr">{lead.email}</bdi>
                      </a>
                    )}
                  </td>
                  <td className={cn(TD, 'tabular-nums')}>{lead.fleet_size ?? '—'}</td>
                  <td className={cn(TD, 'max-w-xs')}>
                    <p className="text-caption text-muted-foreground whitespace-pre-line line-clamp-3">{lead.message ?? '—'}</p>
                  </td>
                  <td className={TD}>
                    {canEdit ? (
                      <Select aria-label={`حالة طلب ${lead.company}`} value={lead.status} disabled={busy === lead.id} onChange={(e) => void change(lead, e.target.value as LeadStatus)} className="h-9 text-small" wrapperClassName="w-36">
                        {(Object.keys(STATUS_LABELS) as LeadStatus[]).map((status) => (
                          <option key={status} value={status}>
                            {STATUS_LABELS[status]}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <span className={cn('inline-flex h-6 items-center rounded-full px-2 text-caption font-semibold', STATUS_TONES[lead.status])}>{STATUS_LABELS[lead.status]}</span>
                    )}
                    {lead.updated_by && <p className="mt-1 text-caption text-muted-foreground"><bdi dir="ltr">{lead.updated_by}</bdi></p>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
