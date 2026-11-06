import Link from 'next/link';
import { Compass } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Pattern } from '@/components/ui/Pattern';
import { Wordmark } from '@/components/brand/Wordmark';

export default function NotFound() {
  return (
    <main className="relative overflow-hidden min-h-screen flex flex-col items-center justify-center gap-12 p-6">
      {/* Sekka "chevron" pattern: direction, for a page that sends you back on the right road. */}
      <Pattern name="chevron" fade="radial" className="text-navy/[0.07]" />
      <Link href="/" className="relative rounded-sm">
        <Wordmark size="lg" />
      </Link>
      <div className="relative text-center max-w-md">
        <div className="mx-auto mb-6 size-14 rounded-md bg-brand-soft text-brand-strong flex items-center justify-center">
          <Compass size={26} />
        </div>
        <p className="text-caption text-brand-strong tabular-nums mb-2">404</p>
        <h1 className="text-h2 mb-2">الصفحة غير موجودة</h1>
        <p className="text-small text-muted-foreground mb-8">الرابط الذي فتحته غير صحيح أو أن صفحة الشركة لم تُنشأ بعد.</p>
        <Button asChild>
          <Link href="/">العودة للرئيسية</Link>
        </Button>
      </div>
    </main>
  );
}
