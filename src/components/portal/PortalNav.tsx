'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { HeartHandshake, Home, UserRound, Wallet } from 'lucide-react';
import { cn } from '@/lib/utils';
import { springSnappy } from '@/lib/motion';
import { portalPaths } from '@/lib/portal/paths';

/** Sekka mobile bottom navigation, in the vendor's color. */
export function PortalNav({ slug }: { slug: string }) {
  const pathname = usePathname();
  const items = [
    { href: portalPaths.home(slug), label: 'الرئيسية', icon: Home, exact: true },
    { href: portalPaths.earnings(slug), label: 'الحسابات', icon: Wallet, exact: false },
    { href: portalPaths.services(slug), label: 'الخدمات', icon: HeartHandshake, exact: false },
    { href: portalPaths.account(slug), label: 'حسابي', icon: UserRound, exact: false },
  ];
  return (
    <nav aria-label="التنقل" className="fixed bottom-0 inset-x-0 z-40 bg-card/95 backdrop-blur border-t pb-[env(safe-area-inset-bottom)]">
      <div className="max-w-2xl mx-auto grid grid-cols-4 h-16">
        {items.map((item) => {
          const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex flex-col items-center justify-center gap-1 text-caption transition-colors duration-150',
                active ? 'text-primary-strong font-semibold' : 'text-muted-foreground'
              )}
            >
              {active && <motion.span layoutId="portal-nav-active" className="absolute top-0 w-10 h-1 rounded-b-full bg-primary" transition={springSnappy} />}
              <Icon size={20} />
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
