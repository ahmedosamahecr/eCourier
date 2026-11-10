import Link from 'next/link';
import { Logo } from '@/components/brand/Logo';
import { Pattern } from '@/components/ui/Pattern';

export const metadata = { title: 'دخول إدارة المنصة' };

/** Operator login and first-password pages remain independent of the operator session. */
export default function AdminAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[42%_58%]">
      <aside className="relative flex min-h-40 items-center justify-center overflow-hidden bg-navy px-6 py-8 text-on-navy lg:min-h-screen">
        <Pattern name="route" fade="radial" className="text-on-navy/[0.09]" />
        <div className="relative text-center">
          <Link href="/" className="inline-flex rounded-sm" aria-label="eCourier">
            <Logo variant="horizontal" tone="reversed" size="xl" decorative />
          </Link>
          <p className="mt-5 text-small text-on-navy-muted">إدارة منصة eCourier</p>
        </div>
      </aside>
      <main className="flex min-h-[calc(100vh-10rem)] items-center justify-center px-5 py-10 lg:min-h-screen lg:py-16">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
