'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { RefreshCw, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Wordmark } from '@/components/brand/Wordmark';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-12 p-6">
      <Link href="/" className="rounded-sm">
        <Wordmark size="lg" />
      </Link>
      <div className="text-center max-w-md">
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
