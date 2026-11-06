import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Wordmark } from '@/components/brand/Wordmark';

export const metadata = { title: 'إدارة المنصة' };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 bg-navy text-white">
        <div className="max-w-screen-xl mx-auto h-16 px-5 lg:px-8 flex items-center justify-between gap-6">
          <Link href="/admin" className="flex items-center gap-4 rounded-sm">
            <Wordmark surface="dark" />
            <span aria-hidden className="h-6 w-px bg-white/20" />
            <span className="text-small font-semibold text-slate-300">إدارة المنصة</span>
          </Link>
          <nav className="flex items-center gap-4 text-small font-medium">
            <Link
              href="/dashboard"
              className="inline-flex min-h-11 items-center gap-2 rounded-sm text-slate-300 hover:text-white transition-colors duration-150"
            >
              <span className="hidden sm:inline">وضع العرض:</span> لوحة الشركة <ArrowLeft size={16} />
            </Link>
          </nav>
        </div>
      </header>
      <div className="max-w-screen-xl mx-auto p-5 lg:p-8">{children}</div>
    </div>
  );
}
