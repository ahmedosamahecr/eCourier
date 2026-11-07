import Link from 'next/link';
import { Wordmark } from '@/components/brand/Wordmark';
import { Pattern } from '@/components/ui/Pattern';

/** Login and first-password pages: no sidebar, no session required. */
export default function StaffAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="relative z-10 h-16 border-b bg-card/85 backdrop-blur">
        <div className="max-w-3xl mx-auto px-5 h-full flex items-center justify-between gap-4">
          <Link href="/" className="rounded-sm">
            <Wordmark />
          </Link>
          <span className="text-caption text-muted-foreground">لوحة الشركة</span>
        </div>
      </header>
      <div className="relative flex-1 overflow-hidden">
        <Pattern name="dots" fade="radial" className="text-navy/[0.09]" />
        <div className="relative max-w-md w-full mx-auto px-5 py-10 lg:py-16">{children}</div>
      </div>
    </div>
  );
}
