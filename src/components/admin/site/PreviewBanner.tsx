'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Eye } from 'lucide-react';

/** Marks a draft preview opened in its own tab; hidden inside the editor's iframe. */
export function PreviewBanner() {
  const [framed, setFramed] = useState(true);
  useEffect(() => setFramed(window.self !== window.top), []);
  if (framed) return null;
  return (
    <div className="bg-warning-soft text-warning-strong border-b border-warning/40 text-small">
      <div className="container py-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <Eye size={14} aria-hidden /> معاينة المسودة
        </span>
        <span>هذا ما سيراه الزوار بعد النشر، وليس الموقع المنشور الآن.</span>
        <Link href="/admin/website" className="font-semibold underline underline-offset-4">
          العودة للمحرر
        </Link>
      </div>
    </div>
  );
}
