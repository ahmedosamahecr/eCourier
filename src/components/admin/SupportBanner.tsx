'use client';

import { useState } from 'react';
import { Eye, LogOut } from 'lucide-react';

/**
 * Persistent bar on top of a tenant's /dashboard during a platform support session (design.md §9):
 * who is looking, that it is read-only, when it ends, and a way out back to the tenant detail.
 */
export function SupportBanner({ companyName, adminEmail, expiresAt }: { companyName: string; adminEmail: string; expiresAt: string }) {
  const [busy, setBusy] = useState(false);
  const ends = new Date(expiresAt).toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' });

  async function end() {
    setBusy(true);
    try {
      const res = await fetch('/api/admin/impersonation/end', { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as { redirect?: string };
      window.location.assign(data.redirect ?? '/admin');
    } catch {
      window.location.assign('/admin');
    }
  }

  return (
    <div role="status" className="sticky top-0 z-50 bg-warning text-navy">
      <div className="max-w-screen-xl mx-auto px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-small">
        <p className="inline-flex items-center gap-2 font-semibold">
          <Eye size={16} aria-hidden />
          أنت تشاهد لوحة «{companyName}» — جلسة إدارة المنصة للعرض فقط
          <span className="font-normal">
            (<bdi dir="ltr">{adminEmail}</bdi> · تنتهي {ends})
          </span>
        </p>
        <button
          type="button"
          onClick={end}
          disabled={busy}
          className="inline-flex min-h-9 items-center gap-2 rounded-sm border border-control bg-navy px-3 text-caption font-bold text-on-navy hover:bg-navy-hover disabled:opacity-60"
        >
          <LogOut size={14} /> {busy ? 'جارٍ الإنهاء…' : 'إنهاء جلسة الدعم'}
        </button>
      </div>
    </div>
  );
}
