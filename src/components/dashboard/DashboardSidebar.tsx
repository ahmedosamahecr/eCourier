'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { ExternalLink, KanbanSquare, LayoutDashboard, Settings, ShieldCheck, Wallet } from 'lucide-react';
import type { Vendor } from '@/types';
import { cn, daysUntil } from '@/lib/utils';
import { springSnappy } from '@/lib/motion';
import { SubscriptionBadge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Primitives';
import { Wordmark } from '@/components/brand/Wordmark';

const navItems = [
  { href: '/dashboard', label: 'نظرة عامة', icon: LayoutDashboard },
  { href: '/dashboard/pipeline', label: 'المتقدمين', icon: KanbanSquare },
  { href: '/dashboard/payroll', label: 'المرتبات', icon: Wallet },
  { href: '/dashboard/settings', label: 'الإعدادات', icon: Settings },
];

function useActive() {
  const pathname = usePathname();
  return (href: string) => (href === '/dashboard' ? pathname === href : pathname.startsWith(href));
}

/** Deep Navy sidebar: the brand foundation of the 60-25-10-5 ratio, with the dark-surface wordmark. */
export function DashboardSidebar({ vendor }: { vendor: Vendor }) {
  const isActive = useActive();
  const trialDays = daysUntil(vendor.trial_ends_at);

  return (
    <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-navy text-white sticky top-0 h-screen">
      <div className="px-6 pt-8 pb-8">
        <Link href="/" className="inline-block rounded-sm">
          <Wordmark surface="dark" />
        </Link>
        <p className="mt-3 text-caption text-slate-400">لوحة الشركة</p>
      </div>

      <nav className="px-3 flex flex-col gap-1" aria-label="التنقل الرئيسي">
        {navItems.map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex items-center gap-3 h-11 px-3 rounded-sm text-small font-semibold transition-colors duration-150',
                active ? 'text-white' : 'text-slate-300 hover:text-white hover:bg-white/5'
              )}
            >
              {active && (
                <motion.span layoutId="sidebar-active" className="absolute inset-0 rounded-sm bg-white/10" transition={springSnappy}>
                  <span className="absolute inset-y-2 start-0 w-1 rounded-full bg-brand" />
                </motion.span>
              )}
              <Icon size={18} className={cn('relative z-10', active && 'text-brand')} />
              <span className="relative z-10">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="px-3 mt-8">
        <p className="px-3 text-caption text-slate-400 mb-1">صفحتك العامة</p>
        <a
          href={`/v/${vendor.slug}`}
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-between gap-2 h-11 px-3 rounded-sm text-small text-slate-300 hover:text-white hover:bg-white/5 transition-colors duration-150"
        >
          <span className="truncate font-medium" dir="ltr">
            /v/{vendor.slug}
          </span>
          <ExternalLink size={16} className="shrink-0" />
        </a>
        <a
          href={`/v/${vendor.slug}/portal/login`}
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-between gap-2 h-11 px-3 rounded-sm text-small text-slate-300 hover:text-white hover:bg-white/5 transition-colors duration-150"
        >
          <span className="truncate font-medium">بورتال المندوبين</span>
          <ExternalLink size={16} className="shrink-0" />
        </a>
      </div>

      <div className="mt-auto p-3 space-y-2">
        <div className="rounded-md border border-white/10 bg-white/5 p-4">
          <div className="flex items-center gap-3">
            <Avatar name={vendor.company_name} color={vendor.theme_color} size="md" />
            <div className="min-w-0">
              <p className="text-small font-bold truncate">{vendor.company_name}</p>
              <p className="text-caption font-normal text-slate-400 truncate">{vendor.owner_name}</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <SubscriptionBadge status={vendor.subscription_status} className="h-6 px-2" />
            {vendor.subscription_status === 'trial' && trialDays !== null && (
              <span className="text-caption font-normal text-slate-400 tabular-nums">
                {trialDays > 0 ? `${trialDays} أيام متبقية` : 'انتهت التجربة'}
              </span>
            )}
          </div>
        </div>

        <Link
          href="/admin"
          className="flex items-center gap-2 h-11 px-3 rounded-sm text-caption font-medium text-slate-400 hover:text-white hover:bg-white/5 transition-colors duration-150"
        >
          <ShieldCheck size={16} />
          وضع العرض: إدارة المنصة
        </Link>
      </div>
    </aside>
  );
}

export function DashboardMobileNav({ vendor }: { vendor: Vendor }) {
  const isActive = useActive();

  return (
    <>
      <header className="lg:hidden sticky top-0 z-40 bg-navy text-white">
        <div className="h-14 px-4 flex items-center justify-between gap-4">
          <Link href="/" className="rounded-sm">
            <Wordmark surface="dark" size="sm" />
          </Link>
          <a
            href={`/v/${vendor.slug}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-2 text-caption text-slate-300 hover:text-white"
          >
            صفحة التقديم <ExternalLink size={14} />
          </a>
        </div>
      </header>

      {/* Sekka mobile bottom navigation */}
      <nav
        aria-label="التنقل"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-card/95 backdrop-blur border-t pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 h-16">
          {navItems.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex flex-col items-center justify-center gap-1 text-caption transition-colors duration-150',
                  active ? 'text-brand-strong' : 'text-muted-foreground'
                )}
              >
                {active && (
                  <motion.span layoutId="mobile-active" className="absolute top-0 w-10 h-1 rounded-b-full bg-brand" transition={springSnappy} />
                )}
                <Icon size={20} />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
