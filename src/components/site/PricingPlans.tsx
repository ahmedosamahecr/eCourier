'use client';

import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatPiasters } from '@/lib/money';
import type { PublicPlan, SiteRenderContext } from '@/lib/site/render';
import type { SiteLink as SiteLinkValue } from '@/lib/site/types';
import { SegmentedControl } from '@/components/ui/Primitives';
import { SiteButton } from './primitives';

/** Plan cards from the live catalogue with a monthly/annual switch (design.md D13). */
export function PricingPlans({
  plans,
  defaultInterval,
  highlight,
  showEntitlements,
  button,
  ctx,
}: {
  plans: PublicPlan[];
  defaultInterval: 'monthly' | 'annual';
  highlight: string;
  showEntitlements: boolean;
  button: SiteLinkValue;
  ctx: SiteRenderContext;
}) {
  const [interval, setInterval] = useState<'monthly' | 'annual'>(defaultInterval);
  const bestSaving = Math.max(0, ...plans.map((p) => p.savings_percent));
  if (plans.length === 0) return <p className="text-center text-muted-foreground">الباقات تظهر هنا قريبًا.</p>;

  return (
    <div>
      <div className="flex justify-center mb-10">
        <SegmentedControl
          ariaLabel="فترة الدفع"
          value={interval}
          onChange={setInterval}
          options={[
            { value: 'monthly', label: 'شهري' },
            { value: 'annual', label: bestSaving > 0 ? `سنوي · وفّر حتى ${bestSaving}%` : 'سنوي' },
          ]}
        />
      </div>
      <div className={cn('grid grid-cols-1 gap-5 items-stretch', plans.length >= 3 ? 'lg:grid-cols-3' : plans.length === 2 ? 'sm:grid-cols-2 max-w-3xl mx-auto' : 'max-w-md mx-auto')}>
        {plans.map((plan) => {
          const featured = plan.code === highlight;
          const price = interval === 'annual' ? plan.annual_piasters : plan.monthly_piasters;
          return (
            <div key={plan.code} className={cn('relative flex flex-col rounded-lg border bg-card p-6 shadow-sm', featured && 'border-primary ring-2 ring-primary/25 shadow-md')}>
              {featured && <span className="absolute -top-3 start-6 inline-flex h-6 items-center rounded-full bg-primary px-3 text-caption font-semibold text-primary-foreground">الأكثر اختيارًا</span>}
              <h3 className="text-h3">{plan.name}</h3>
              {plan.description && <p className="mt-1 text-small text-muted-foreground">{plan.description}</p>}
              <p className="mt-6 flex items-baseline gap-1">
                <span className="text-display tracking-tight tabular-nums">{formatPiasters(price)}</span>
                <span className="text-small text-muted-foreground">/ {interval === 'annual' ? 'سنة' : 'شهر'}</span>
              </p>
              <p className="mt-1 min-h-[1.5rem] text-caption text-muted-foreground">
                {interval === 'annual' && plan.savings_percent > 0 ? (
                  <span className="font-semibold text-success-strong">وفّر {plan.savings_percent}% مقارنة بالدفع الشهري</span>
                ) : plan.trial_days > 0 ? (
                  `تجربة مجانية ${plan.trial_days} يومًا`
                ) : null}
              </p>
              <SiteButton link={button} ctx={ctx} variant={featured ? 'primary' : 'outline'} size="md" className="mt-6 w-full" />
              {showEntitlements && (
                <ul className="mt-6 pt-6 border-t space-y-2.5 text-small">
                  {plan.entitlements.map((item) => (
                    <li key={item.label} className={cn('flex items-start gap-2', !item.included && 'text-muted-foreground')}>
                      {item.included ? <Check size={16} aria-hidden className="mt-0.5 shrink-0 text-success-strong" /> : <X size={16} aria-hidden className="mt-0.5 shrink-0" />}
                      <span>
                        {item.label}
                        {item.value && <span className="font-semibold">: {item.value}</span>}
                        {!item.included && <span className="sr-only"> (غير متاح)</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
