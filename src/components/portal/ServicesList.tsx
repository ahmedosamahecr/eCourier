'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, HeartHandshake } from 'lucide-react';
import type { OptionalService, ServiceSubscription } from '@/types';
import { formatPiasters } from '@/lib/money';
import { weekDatesLabel } from '@/lib/payroll/engine';
import { portalPaths } from '@/lib/portal/paths';
import { isolateLtr } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

export interface ServiceItem {
  service: OptionalService;
  subscription: ServiceSubscription | null;
}

/**
 * The optional services with subscribe / cancel. A change applies to `effectiveWeek` (this week
 * while its payslip is unpublished, else next week), which the courier is told before confirming.
 */
export function ServicesList({ slug, items, effectiveWeek, currentWeek }: { slug: string; items: ServiceItem[]; effectiveWeek: string; currentWeek: string }) {
  const router = useRouter();
  const toast = useToast();
  const [confirm, setConfirm] = useState<{ item: ServiceItem; action: 'subscribe' | 'cancel' } | null>(null);
  const [busy, setBusy] = useState(false);
  const appliesNow = effectiveWeek === currentWeek;
  const whenText = appliesNow ? 'من هذا الأسبوع' : `من الأسبوع القادم (${isolateLtr(weekDatesLabel(effectiveWeek))})`;

  async function run() {
    if (!confirm) return;
    setBusy(true);
    try {
      const res = await fetch('/api/portal/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ service_id: confirm.item.service.id, action: confirm.action }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
      if (res.status === 401 && data.code === 'session') {
        router.replace(`${portalPaths.login(slug)}?reason=expired`);
        return;
      }
      if (!res.ok) {
        toast.error(data.error ?? 'تعذر تنفيذ الطلب');
        return;
      }
      toast.success(confirm.action === 'subscribe' ? `تم الاشتراك في ${confirm.item.service.name}` : `تم إلغاء اشتراك ${confirm.item.service.name}`, `يسري ${whenText}.`);
      setConfirm(null);
      router.refresh();
    } catch {
      toast.error('تعذر الاتصال بالخادم');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ul className="space-y-3">
        {items.map(({ service, subscription }) => {
          const active = subscription !== null;
          const startsLater = active && subscription.started_week > currentWeek;
          return (
            <li key={service.id}>
              <Card className="p-5">
                <div className="flex items-start gap-4">
                  <span className="size-11 rounded-sm bg-teal-soft text-teal-strong flex items-center justify-center shrink-0">
                    <HeartHandshake size={22} />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="text-body font-bold">{service.name}</h2>
                      <p className="text-small font-bold tabular-nums whitespace-nowrap">
                        {formatPiasters(service.weekly_fee_piasters)} <span className="text-caption font-normal text-muted-foreground">/ أسبوع</span>
                      </p>
                    </div>
                    {service.description && <p className="text-small text-muted-foreground mt-1">{service.description}</p>}
                    {active && (
                      <p className="mt-2 inline-flex items-center gap-1.5 text-caption font-medium text-success-strong">
                        <Check size={14} aria-hidden />
                        {startsLater ? `مشترك · يبدأ الخصم من أسبوع ${isolateLtr(weekDatesLabel(subscription.started_week))}` : 'مشترك · يُخصم أسبوعيًا من تقفيلتك'}
                      </p>
                    )}
                    {!service.is_active && <p className="mt-2 text-caption text-warning-strong">الخدمة لم تعد متاحة للاشتراك الجديد.</p>}
                  </div>
                </div>
                <div className="mt-4 flex justify-end">
                  {active ? (
                    <Button variant="outline" size="sm" onClick={() => setConfirm({ item: { service, subscription }, action: 'cancel' })}>
                      إلغاء الاشتراك
                    </Button>
                  ) : (
                    <Button size="sm" disabled={!service.is_active} onClick={() => setConfirm({ item: { service, subscription }, action: 'subscribe' })}>
                      اشترك
                    </Button>
                  )}
                </div>
              </Card>
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        tone={confirm?.action === 'cancel' ? 'destructive' : 'primary'}
        open={confirm !== null}
        onClose={() => (busy ? null : setConfirm(null))}
        onConfirm={run}
        loading={busy}
        title={confirm?.action === 'subscribe' ? `الاشتراك في ${confirm.item.service.name}؟` : `إلغاء اشتراك ${confirm?.item.service.name ?? ''}؟`}
        description={
          confirm?.action === 'subscribe'
            ? `سيُخصم ${formatPiasters(confirm.item.service.weekly_fee_piasters)} من تقفيلتك كل أسبوع، ${whenText}. يمكنك الإلغاء في أي وقت.`
            : `يتوقف الخصم ${whenText}. ${appliesNow ? '' : 'أسبوعك الحالي محسوب بالفعل.'}`
        }
        confirmLabel={confirm?.action === 'subscribe' ? 'تأكيد الاشتراك' : 'تأكيد الإلغاء'}
      />
    </>
  );
}
