import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Pattern } from '@/components/ui/Pattern';
import { Logo } from '@/components/brand/Logo';

export default function NotFound() {
  return (
    <main className="relative overflow-hidden min-h-screen flex flex-col items-center justify-center gap-8 p-6">
      <Pattern name="parcel" fade="radial" className="text-navy/[0.07]" />
      <Link href="/" className="relative rounded-sm" aria-label="eCourier">
        <Logo variant="icon" size="xl" decorative />
      </Link>
      <div className="relative text-center max-w-md">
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
