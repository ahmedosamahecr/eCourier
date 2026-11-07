import Link from 'next/link';
import { Wordmark } from '@/components/brand/Wordmark';
import { Pattern } from '@/components/ui/Pattern';

export const metadata = { title: 'دخول إدارة المنصة' };

/** Operator login and first-password pages: no sidebar, no session required. */
export default function AdminAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="relative z-10 h-16 bg-navy text-white">
        <div className="max-w-3xl mx-auto px-5 h-full flex items-center justify-between gap-4">
          <Link href="/" className="rounded-sm">
            <Wordmark surface="dark" />
          </Link>
          <span className="text-caption text-slate-300">إدارة المنصة</span>
        </div>
      </header>
      <div className="relative flex-1 overflow-hidden">
        <Pattern name="dots" fade="radial" className="text-navy/[0.09]" />
        <div className="relative max-w-md w-full mx-auto px-5 py-10 lg:py-16">{children}</div>
      </div>
    </div>
  );
}
