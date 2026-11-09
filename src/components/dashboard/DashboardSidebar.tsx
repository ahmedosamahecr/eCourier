'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { ExternalLink, KanbanSquare, LayoutDashboard, LogOut, Settings, ShieldCheck, Wallet, type LucideIcon } from 'lucide-react';
import type { Vendor } from '@/types';
import { cn, daysUntil } from '@/lib/utils';
import { springSnappy } from '@/lib/motion';
import { ROLE_META, hasPermission, type Permission } from '@/lib/staff/permissions';
import type { StaffClientInfo } from '@/lib/staff/session';
import { signOutStaff } from '@/lib/staff/client';
import { SubscriptionBadge } from '@/components/ui/Badge';
import { Wordmark } from '@/components/brand/Wordmark';
import { TenantBrandMark } from '@/components/brand/TenantBrandMark';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Shown when the member holds any of these. Hiding is a courtesy: every page checks for itself. */
  anyOf: Permission[];
}

const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', label: 'نظرة عامة', icon: LayoutDashboard, anyOf: ['dashboard.view'] },
  { href: '/dashboard/pipeline', label: 'المتقدمين', icon: KanbanSquare, anyOf: ['dashboard.view'] },
  { href: '/dashboard/payroll', label: 'المرتبات', icon: Wallet, anyOf: ['payroll.read'] },
  { href: '/dashboard/settings', label: 'الإعدادات', icon: Settings, anyOf: ['vendor.settings', 'services.manage', 'team.manage'] },
];

export interface DashboardFeatures {
  payroll: boolean;
  courierPortal: boolean;
  customBranding: boolean;
}

function visibleNav(staff: StaffClientInfo, features: DashboardFeatures): NavItem[] {
  return NAV_ITEMS.filter((item) => item.anyOf.some((p) => hasPermission(staff.permissions, p)) && (item.href !== '/dashboard/payroll' || features.payroll));
}

function useActive() {
  const pathname = usePathname();
  return (href: string) => (href === '/dashboard' ? pathname === href : pathname.startsWith(href));
}

function SignOutButton({ className }: { className?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void signOutStaff();
      }}
      className={cn(
        'flex items-center gap-2 h-11 px-3 rounded-sm text-small font-medium text-slate-300 hover:text-white hover:bg-white/5 transition-colors duration-150 disabled:opacity-60',
        className
      )}
    >
      <LogOut size={16} />
      {busy ? 'جارٍ الخروج…' : 'تسجيل الخروج'}
    </button>
  );
}

interface Props {
  vendor: Vendor;
  staff: StaffClientInfo;
  features: DashboardFeatures;
}

/** Deep Navy sidebar: the brand foundation of the 60-25-10-5 ratio, with the dark-surface wordmark. */
export function DashboardSidebar({ vendor, staff, features }: Props) {
  const isActive = useActive();
  const trialDays = daysUntil(vendor.trial_ends_at);
  const items = visibleNav(staff, features);

  return (
    <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-navy text-white sticky top-0 h-screen">
      <div className="px-6 pt-8 pb-8">
        <Link href="/" className="inline-block rounded-sm">
          <Wordmark surface="dark" />
        </Link>
        <p className="mt-3 text-caption text-slate-400">لوحة الشركة</p>
      </div>

      <nav className="px-3 flex flex-col gap-1" aria-label="التنقل الرئيسي">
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
        {features.courierPortal && (
          <a
            href={`/v/${vendor.slug}/portal/login`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-2 h-11 px-3 rounded-sm text-small text-slate-300 hover:text-white hover:bg-white/5 transition-colors duration-150"
          >
            <span className="truncate font-medium">بورتال المندوبين</span>
            <ExternalLink size={16} className="shrink-0" />
          </a>
        )}
      </div>

      <div className="mt-auto p-3 space-y-2">
        <div className="rounded-md border border-white/10 bg-white/5 p-4">
          <div className="flex items-center gap-3">
            <TenantBrandMark vendor={vendor} size="md" />
            <div className="min-w-0">
              <p className="text-small font-bold truncate">{staff.name}</p>
              <p className="text-caption font-normal text-slate-400 truncate">{vendor.company_name}</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="inline-flex items-center h-6 px-2 rounded-full bg-white/10 text-caption text-slate-200">
              {staff.is_owner ? 'المالك' : ROLE_META[staff.role].label}
            </span>
            <SubscriptionBadge status={vendor.subscription_status} className="h-6 px-2" />
          </div>
          {vendor.subscription_status === 'trial' && trialDays !== null && (
            <p className="mt-2 text-caption font-normal text-slate-400 tabular-nums">
              {trialDays > 0 ? `${trialDays} أيام متبقية من التجربة` : 'انتهت التجربة'}
            </p>
          )}
        </div>

        {/* During a platform support session the banner ends the session instead. */}
        {!staff.support && <SignOutButton className="w-full" />}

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

export function DashboardMobileNav({ vendor, staff, features }: Props) {
  const isActive = useActive();
  const items = visibleNav(staff, features);

  return (
    <>
      <header className="lg:hidden sticky top-0 z-40 bg-navy text-white">
        <div className="h-14 px-4 flex items-center justify-between gap-4">
          <Link href="/" className="rounded-sm">
            <Wordmark surface="dark" size="sm" />
          </Link>
          <div className="flex items-center gap-1">
            <a
              href={`/v/${vendor.slug}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-2 px-2 text-caption text-slate-300 hover:text-white"
            >
              صفحة التقديم <ExternalLink size={14} />
            </a>
            <button
              type="button"
              hidden={Boolean(staff.support)}
              onClick={() => void signOutStaff()}
              aria-label="تسجيل الخروج"
              title={`${staff.name} · ${staff.is_owner ? 'المالك' : ROLE_META[staff.role].label}`}
              className="inline-flex size-11 items-center justify-center rounded-sm text-slate-300 hover:text-white hover:bg-white/5"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </header>

      {/* Sekka mobile bottom navigation */}
      <nav
        aria-label="التنقل"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-card/95 backdrop-blur border-t pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid h-16" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
          {items.map((item) => {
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
