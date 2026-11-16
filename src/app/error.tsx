'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { RefreshCw, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Pattern } from '@/components/ui/Pattern';
import { Logo } from '@/components/brand/Logo';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('eCourier route error', error.digest ?? 'no-digest');
  }, [error.digest]);

  return (
    <main className="relative min-h-screen overflow-hidden flex flex-col items-center justify-center gap-8 p-6">
      <Pattern name="tape" fade="radial" className="text-danger/[0.07]" />
      <Link href="/" className="relative rounded-sm" aria-label="eCourier">
        <Logo variant="icon" size="xl" decorative />
      </Link>
      <div className="relative text-center max-w-md">
        <div className="mx-auto mb-6 size-14 rounded-md bg-danger-soft text-danger-strong flex items-center justify-center">
          <TriangleAlert size={26} />
        </div>
        <h1 className="text-h2 mb-2">حدث خطأ غير متوقع</h1>
        <p className="text-small text-muted-foreground mb-8">
          لم نتمكن من عرض هذه الصفحة. جرّب مرة أخرى، وإذا تكرر الخطأ ارجع للرئيسية.
        </p>
        <div className="flex justify-center gap-2">
          <Button onClick={reset}>
            <RefreshCw size={16} /> إعادة المحاولة
          </Button>
          <Button variant="outline" asChild>
            <Link href="/">الرئيسية</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
