'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { Building2, Globe, History, Layers, LayoutDashboard, LogOut, Receipt, Settings, TicketPercent, Users, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { springSnappy } from '@/lib/motion';
import { PLATFORM_ROLE_META, hasPlatformPermission, type PlatformPermission } from '@/lib/platform/permissions';
import type { AdminClientInfo } from '@/lib/platform/session';
import { signOutAdmin } from '@/lib/platform/client';
import { Avatar } from '@/components/ui/Primitives';
import { Logo } from '@/components/brand/Logo';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Hiding is a courtesy: every page checks its own permission. */
  permission: PlatformPermission;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/admin', label: 'نظرة عامة', icon: LayoutDashboard, permission: 'platform.view' },
  { href: '/admin/tenants', label: 'الشركات', icon: Building2, permission: 'platform.view' },
  { href: '/admin/plans', label: 'الباقات', icon: Layers, permission: 'platform.view' },
  { href: '/admin/coupons', label: 'الكوبونات', icon: TicketPercent, permission: 'platform.view' },
  { href: '/admin/billing', label: 'الفوترة', icon: Receipt, permission: 'platform.view' },
  { href: '/admin/staff', label: 'فرق الشركات', icon: Users, permission: 'platform.view' },
  { href: '/admin/website', label: 'الموقع', icon: Globe, permission: 'platform.view' },
  { href: '/admin/activity', label: 'السجل', icon: History, permission: 'platform.view' },
  { href: '/admin/settings', label: 'الإعدادات', icon: Settings, permission: 'operators.manage' },
];

function useActive() {
  const pathname = usePathname();
  return (href: string) => (href === '/admin' ? pathname === href : pathname.startsWith(href));
}

function visibleNav(operator: AdminClientInfo): NavItem[] {
  return NAV_ITEMS.filter((item) => hasPlatformPermission(operator.permissions, item.permission));
}

/** Platform console navigation. Same structure as the tenant dashboard sidebar, kept independent of it. */
export function AdminSidebar({ operator, demo, initialNewLeads }: { operator: AdminClientInfo; demo: boolean; initialNewLeads: number }) {
  const isActive = useActive();
  const [leaving, setLeaving] = useState(false);
  const [newLeads, setNewLeads] = useState(initialNewLeads);
  const items = visibleNav(operator);
  const leadCountLabel = newLeads > 99 ? '99+' : newLeads.toLocaleString('en-US');

  useEffect(() => setNewLeads(initialNewLeads), [initialNewLeads]);
  useEffect(() => {
    let active = true;
    async function refreshLeadCount() {
      try {
        const response = await fetch('/api/admin/site/leads?summary=1', { cache: 'no-store' });
        if (!response.ok) return;
        const payload = (await response.json()) as { new_count?: unknown };
        if (active && typeof payload.new_count === 'number') setNewLeads(payload.new_count);
      } catch {
        // The next poll or navigation retries; navigation and other console actions stay available.
      }
    }
    const timer = window.setInterval(() => void refreshLeadCount(), 30_000);
    const onVisible = () => document.visibilityState === 'visible' && void refreshLeadCount();
    window.addEventListener('ecourier:site-leads-changed', refreshLeadCount);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('ecourier:site-leads-changed', refreshLeadCount);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return (
    <>
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-navy text-on-navy sticky top-0 h-screen">
        <div className="px-6 pt-8 pb-8">
          <Link href="/admin" className="inline-flex items-center gap-2 rounded-sm" aria-label="eCourier Console">
            <Logo variant="horizontal" tone="reversed" size="md" decorative />
            <span dir="ltr" lang="en" className="text-caption font-bold text-on-navy-muted">Console</span>
          </Link>
          <p className="mt-3 text-caption text-on-navy-subtle">إدارة المنصة</p>
        </div>

        <nav className="px-3 flex flex-col gap-1" aria-label="أقسام لوحة المنصة">
          {items.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex items-center gap-3 h-11 px-3 rounded-sm text-small font-semibold transition-colors duration-150',
                  active ? 'text-on-navy' : 'text-on-navy-muted hover:text-on-navy hover:bg-on-navy/5'
                )}
              >
                {active && (
                  <motion.span layoutId="admin-sidebar-active" className="absolute inset-0 rounded-sm bg-on-navy/10" transition={springSnappy}>
                    <span className="absolute inset-y-2 start-0 w-1 rounded-full bg-brand" />
                  </motion.span>
                )}
                <Icon size={18} className={cn('relative z-10', active && 'text-brand')} />
                <span className="relative z-10">{item.label}</span>
                {item.href === '/admin/website' && newLeads > 0 && (
                  <span
                    className="relative z-10 ms-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-caption font-bold text-brand-foreground tabular-nums"
                    aria-label={`${newLeads} طلب تواصل جديد`}
                  >
                    {leadCountLabel}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto p-3 space-y-2">
          <div className="rounded-md border border-on-navy/10 bg-on-navy/5 p-4">
            <div className="flex items-center gap-3">
              <Avatar name={operator.name} size="md" />
              <div className="min-w-0">
                <p className="text-small font-bold truncate">{operator.name}</p>
                <bdi className="block text-caption font-normal text-on-navy-subtle truncate" dir="ltr">
                  {operator.email}
                </bdi>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center h-6 px-2 rounded-full bg-on-navy/10 text-caption text-on-navy-muted">
                {PLATFORM_ROLE_META[operator.role].label}
              </span>
              {demo && (
                <span className="inline-flex items-center h-6 px-2 rounded-full border border-warning-bright/40 bg-warning-bright/10 text-caption text-warning-bright">
                  بيانات تجريبية
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={leaving}
            onClick={() => {
              setLeaving(true);
              void signOutAdmin();
            }}
            className="w-full flex items-center gap-2 h-11 px-3 rounded-sm text-small font-medium text-on-navy-muted hover:text-on-navy hover:bg-on-navy/5 transition-colors duration-150 disabled:opacity-60"
          >
            <LogOut size={16} />
            {leaving ? 'جارٍ الخروج…' : 'تسجيل الخروج'}
          </button>
        </div>
      </aside>

      {/* Mobile: top bar with the sections as a scrollable row. */}
      <header className="lg:hidden sticky top-0 z-40 bg-navy text-on-navy">
        <div className="h-14 px-4 flex items-center justify-between gap-4">
          <Link href="/admin" className="inline-flex items-center gap-2 rounded-sm" aria-label="eCourier Console">
            <Logo variant="horizontal" tone="reversed" size="sm" decorative />
            <span dir="ltr" lang="en" className="text-caption font-bold text-on-navy-muted">Console</span>
          </Link>
          <button
            type="button"
            onClick={() => void signOutAdmin()}
            aria-label="تسجيل الخروج"
            title={`${operator.name} · ${PLATFORM_ROLE_META[operator.role].label}`}
            className="inline-flex size-11 items-center justify-center rounded-sm text-on-navy-muted hover:text-on-navy hover:bg-on-navy/5"
          >
            <LogOut size={18} />
          </button>
        </div>
        <nav aria-label="أقسام لوحة المنصة" className="flex gap-1 overflow-x-auto px-3 pb-2">
          {items.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn('shrink-0 inline-flex items-center h-9 px-3 rounded-full text-caption', active ? 'bg-on-navy/15 text-on-navy' : 'text-on-navy-muted')}
              >
                {item.label}
                {item.href === '/admin/website' && newLeads > 0 && (
                  <span className="ms-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-caption font-bold text-brand-foreground tabular-nums">
                    {leadCountLabel}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </header>
    </>
  );
}
