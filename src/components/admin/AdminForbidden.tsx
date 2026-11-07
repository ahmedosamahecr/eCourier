import Link from 'next/link';
import { ArrowRight, ShieldOff } from 'lucide-react';
import { Button } from '@/components/ui/Button';

/** Shown when an operator opens a console page their role does not cover; the API refuses it too. */
export function AdminForbidden() {
  return (
    <div className="py-16 lg:py-24">
      <div className="max-w-md mx-auto text-center">
        <div className="size-14 rounded-md mx-auto flex items-center justify-center bg-warning-soft text-warning-strong mb-6">
          <ShieldOff size={26} />
        </div>
        <h1 className="text-h2 mb-3">ليس لديك صلاحية لهذه الصفحة</h1>
        <p className="text-small text-muted-foreground mb-8">دورك في فريق المنصة لا يشمل هذا القسم. اطلب من مدير المنصة تعديل دورك إن كنت تحتاجه.</p>
        <Button asChild variant="outline">
          <Link href="/admin">
            <ArrowRight size={16} /> العودة إلى لوحة المنصة
          </Link>
        </Button>
      </div>
    </div>
  );
}
