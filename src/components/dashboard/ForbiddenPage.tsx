import Link from 'next/link';
import { ArrowRight, ShieldOff } from 'lucide-react';
import { Button } from '@/components/ui/Button';

/**
 * Shown when a signed-in member opens a dashboard page their role does not cover. Hiding links is a
 * courtesy; this page is what the direct URL gets. The API behind it answers 403 on its own.
 */
export function ForbiddenPage({ title = 'ليس لديك صلاحية لهذه الصفحة', description }: { title?: string; description?: string }) {
  return (
    <div className="container py-16 lg:py-24">
      <div className="max-w-md mx-auto text-center">
        <div className="size-14 rounded-md mx-auto flex items-center justify-center bg-warning-soft text-warning-strong mb-6">
          <ShieldOff size={26} />
        </div>
        <h1 className="text-h2 mb-3">{title}</h1>
        <p className="text-small text-muted-foreground mb-8">
          {description ?? 'دورك في الفريق لا يشمل هذا الجزء من اللوحة. إن كنت تحتاجه، اطلب من مالك الحساب تعديل صلاحياتك.'}
        </p>
        <Button asChild variant="outline">
          <Link href="/dashboard">
            <ArrowRight size={16} /> العودة إلى النظرة العامة
          </Link>
        </Button>
      </div>
    </div>
  );
}
