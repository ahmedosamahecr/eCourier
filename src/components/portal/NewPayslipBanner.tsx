'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { portalPaths } from '@/lib/portal/paths';
import { Alert } from '@/components/ui/Alert';

const storageKey = (applicantId: string) => `ecourier.portal.seen.${applicantId}`;

/**
 * "A new payslip is waiting" banner. Remembers, per device, the newest payslip version the
 * courier has opened (localStorage), so the banner shows again when the team publishes or updates
 * a payslip. Rendered nowhere on the server to keep hydration stable.
 */
export function NewPayslipBanner({ slug, applicantId, payslipId, version, weekLabel }: { slug: string; applicantId: string; payslipId: string; version: string; weekLabel: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      setShow(window.localStorage.getItem(storageKey(applicantId)) !== version);
    } catch {
      setShow(false);
    }
  }, [applicantId, version]);
  if (!show) return null;
  return (
    <Alert
      tone="info"
      icon={<Sparkles size={18} />}
      title={`تقفيلة ${weekLabel} جاهزة`}
      action={
        <Link href={portalPaths.payslip(slug, payslipId)} className="text-small font-semibold text-info-strong underline-offset-4 hover:underline min-h-11 inline-flex items-center">
          افتحها
        </Link>
      }
      className="mb-6"
    >
      تمت مراجعة أسبوعك ونشره. افتح التقفيلة لتشاهد التفاصيل.
    </Alert>
  );
}

/** Marks the newest payslip as seen on this device; placed on the payslip page. */
export function MarkPayslipSeen({ applicantId, version }: { applicantId: string; version: string }) {
  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey(applicantId), version);
    } catch {
      // Private mode or storage disabled: the banner simply keeps showing.
    }
  }, [applicantId, version]);
  return null;
}
