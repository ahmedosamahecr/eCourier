'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { SubscriptionStatus } from '@/types';
import { SUBSCRIPTION_META } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { Select } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';

const statuses: SubscriptionStatus[] = ['trial', 'active', 'expired', 'suspended'];

export default function VendorActions({
  vendorId,
  vendorName,
  currentStatus,
}: {
  vendorId: string;
  vendorName: string;
  currentStatus: SubscriptionStatus;
}) {
  const [status, setStatus] = useState(currentStatus);
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const toast = useToast();

  async function handleChange(next: SubscriptionStatus) {
    const prev = status;
    setStatus(next);
    setSaving(true);
    try {
      const res = await fetch(`/api/vendors/${vendorId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscription_status: next }),
      });
      if (!res.ok) throw new Error();
      toast.success(`${vendorName}: الاشتراك أصبح «${SUBSCRIPTION_META[next].label}»`);
      router.refresh();
    } catch {
      setStatus(prev);
      toast.error('تعذر تغيير حالة الاشتراك');
    } finally {
      setSaving(false);
    }
  }

  const meta = SUBSCRIPTION_META[status];

  return (
    <Select
      value={status}
      disabled={saving}
      onChange={(e) => handleChange(e.target.value as SubscriptionStatus)}
      aria-label={`حالة اشتراك ${vendorName}`}
      // The width goes on the wrapper so the chevron stays inside the colored box.
      wrapperClassName="w-[132px]"
      className={cn('h-9 text-caption border-transparent', meta.soft, meta.text)}
    >
      {statuses.map((s) => (
        <option key={s} value={s}>
          {SUBSCRIPTION_META[s].label}
        </option>
      ))}
    </Select>
  );
}
