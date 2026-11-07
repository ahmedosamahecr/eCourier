'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Ban, CalendarX2, RotateCcw } from 'lucide-react';
import type { Vendor } from '@/types';
import { SUBSCRIPTION_META } from '@/lib/constants';
import { effectiveStatus, statusActionProblem, statusAfterAction, type TenantStatusAction } from '@/lib/platform/billing';
import { adminFetch } from '@/lib/platform/client';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { ReasonDialog } from './ReasonDialog';

const ACTION_META: Record<TenantStatusAction, { label: string; icon: typeof Ban; tone: 'destructive' | 'primary'; description: string }> = {
  suspend: {
    label: 'إيقاف',
    icon: Ban,
    tone: 'destructive',
    description: 'تتحول حالة الشركة إلى «موقوف». منع دخول فريقها وإغلاق نموذج التقديم يُطبَّقان في مهمة لاحقة.',
  },
  reactivate: {
    label: 'إعادة تفعيل',
    icon: RotateCcw,
    tone: 'primary',
    description: 'تعود الشركة إلى الحالة التي تفرضها تواريخها: تجريبي أو نشط أو منتهٍ.',
  },
  mark_expired: {
    label: 'تحويل إلى منتهٍ',
    icon: CalendarX2,
    tone: 'primary',
    description: 'انتهت فترة هذا الاشتراك ولم تُحدَّث حالته بعد.',
  },
};

/**
 * Suspend / reactivate / mark expired for one tenant (tenants.manage), each through ReasonDialog and
 * POST /api/admin/tenants/[id]/status. Only the actions the current state allows are shown.
 */
export function TenantStatusActions({ vendor, now }: { vendor: Vendor; now: number }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState<TenantStatusAction | null>(null);
  const [busy, setBusy] = useState(false);

  const available = (['mark_expired', 'suspend', 'reactivate'] as const).filter((action) => statusActionProblem(action, vendor, now) === null);

  async function run(reason: string) {
    if (!pending) return;
    setBusy(true);
    const result = await adminFetch<{ vendor: Vendor }>(`/api/admin/tenants/${vendor.id}/status`, { method: 'POST', body: { action: pending, reason } });
    setBusy(false);
    setPending(null);
    if (!result.ok) {
      if (result.error) toast.error(result.error);
      return;
    }
    toast.success(`${vendor.company_name}: ${SUBSCRIPTION_META[result.data.vendor.subscription_status].label}`);
    router.refresh();
  }

  const meta = pending ? ACTION_META[pending] : null;
  const target = pending ? statusAfterAction(pending, vendor, now) : null;
  const stale = effectiveStatus(vendor, now).stale;

  return (
    <div className="flex flex-wrap items-center gap-1">
      {available.map((action) => {
        const Icon = ACTION_META[action].icon;
        return (
          <Button key={action} size="sm" variant={action === 'mark_expired' && stale ? 'secondary' : 'outline'} onClick={() => setPending(action)}>
            <Icon size={14} /> {ACTION_META[action].label}
          </Button>
        );
      })}
      <ReasonDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        onConfirm={run}
        loading={busy}
        tone={meta?.tone}
        title={meta && target ? `${meta.label}: ${vendor.company_name} ← ${SUBSCRIPTION_META[target].label}` : ''}
        description={meta?.description}
        confirmLabel={meta?.label}
      />
    </div>
  );
}
