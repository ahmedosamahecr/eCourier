'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ExternalLink,
  KanbanSquare,
  LayoutDashboard,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { Vendor } from '@/types';
import { cn, daysUntil } from '@/lib/utils';
import { springSnappy } from '@/lib/motion';
import { ROLE_META, hasPermission, type Permission } from '@/lib/staff/permissions';
import type { StaffClientInfo } from '@/lib/staff/session';
import { signOutStaff } from '@/lib/staff/client';
import { SubscriptionBadge } from '@/components/ui/Badge';
import { Logo } from '@/components/brand/Logo';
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
  return NAV_ITEMS.filter((item) => item.anyOf.some((permission) => hasPermission(staff.permissions, permission)) && (item.href !== '/dashboard/payroll' || features.payroll));
}

function useActive() {
  const pathname = usePathname();
  return (href: string) => (href === '/dashboard' ? pathname === href : pathname.startsWith(href));
}

function SignOutButton({ collapsed = false }: { collapsed?: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void signOutStaff();
      }}
      aria-label={collapsed ? 'تسجيل الخروج' : undefined}
      title={collapsed ? 'تسجيل الخروج' : undefined}
      className={cn(
        'flex h-11 w-full items-center rounded-sm text-small font-medium text-on-navy-muted transition-colors duration-150 hover:bg-on-navy/5 hover:text-on-navy disabled:opacity-60',
        collapsed ? 'justify-center px-0' : 'gap-2 px-3'
      )}
    >
      <LogOut size={16} />
      {!collapsed && (busy ? 'جارٍ الخروج…' : 'تسجيل الخروج')}
    </button>
  );
}

interface Props {
  vendor: Vendor;
  staff: StaffClientInfo;
  features: DashboardFeatures;
}

/** Tenant dashboard shell with local, non-persisted desktop collapse state. */
export function DashboardSidebar({ vendor, staff, features }: Props) {
  const isActive = useActive();
  const trialDays = daysUntil(vendor.trial_ends_at);
  const items = visibleNav(staff, features);
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-screen shrink-0 flex-col bg-navy text-on-navy transition-[width] duration-200 lg:flex',
        collapsed ? 'w-20' : 'w-64'
      )}
    >
      <div className={cn('pt-6 pb-6', collapsed ? 'px-3' : 'px-5')}>
        <div className="flex items-center justify-between gap-2">
          <Link href="/" className="inline-flex rounded-sm" aria-label="eCourier">
            <Logo variant={collapsed ? 'icon' : 'horizontal'} tone="reversed" size={collapsed ? 'lg' : 'md'} decorative />
          </Link>
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-sm text-on-navy-muted hover:bg-on-navy/5 hover:text-on-navy"
              aria-label="طي القائمة الجانبية"
              title="طي القائمة الجانبية"
            >
              <PanelLeftClose size={18} aria-hidden />
            </button>
          )}
        </div>
        {collapsed ? (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            className="mt-3 inline-flex size-11 w-full items-center justify-center rounded-sm text-on-navy-muted hover:bg-on-navy/5 hover:text-on-navy"
            aria-label="توسيع القائمة الجانبية"
            title="توسيع القائمة الجانبية"
          >
            <PanelLeftOpen size={18} aria-hidden />
          </button>
        ) : (
          <p className="mt-2 text-caption text-on-navy-subtle">لوحة الشركة</p>
        )}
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
              aria-label={collapsed ? item.label : undefined}
              title={collapsed ? item.label : undefined}
              className={cn(
                'relative flex h-11 items-center rounded-sm text-small font-semibold transition-colors duration-150',
                collapsed ? 'justify-center px-0' : 'gap-3 px-3',
                active ? 'text-on-navy' : 'text-on-navy-muted hover:bg-on-navy/5 hover:text-on-navy'
              )}
            >
              {active && (
                <motion.span layoutId="sidebar-active" className="absolute inset-0 rounded-sm bg-on-navy/10" transition={springSnappy}>
                  <span className="absolute inset-y-2 start-0 w-1 rounded-full bg-brand" />
                </motion.span>
              )}
              <Icon size={18} className={cn('relative z-10', active && 'text-brand')} />
              {!collapsed && <span className="relative z-10">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      {!collapsed && (
        <div className="px-3 mt-8">
          <p className="px-3 text-caption text-on-navy-subtle mb-1">صفحتك العامة</p>
          <a
            href={`/v/${vendor.slug}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-2 h-11 px-3 rounded-sm text-small text-on-navy-muted hover:text-on-navy hover:bg-on-navy/5 transition-colors duration-150"
          >
            <span className="truncate font-medium" dir="ltr">/v/{vendor.slug}</span>
            <ExternalLink size={16} className="shrink-0" />
          </a>
          {features.courierPortal && (
            <a
              href={`/v/${vendor.slug}/portal/login`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between gap-2 h-11 px-3 rounded-sm text-small text-on-navy-muted hover:text-on-navy hover:bg-on-navy/5 transition-colors duration-150"
            >
              <span className="truncate font-medium">بورتال المندوبين</span>
              <ExternalLink size={16} className="shrink-0" />
            </a>
          )}
        </div>
      )}

      <div className="mt-auto p-3 space-y-2">
        <div className={cn('rounded-md border border-on-navy/15 bg-on-navy/5', collapsed ? 'p-2' : 'p-4')}>
          <div className={cn('flex items-center', collapsed ? 'justify-center' : 'gap-3')}>
            <TenantBrandMark vendor={vendor} size="md" />
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-small font-bold truncate">{staff.name}</p>
                <p className="text-caption font-normal text-on-navy-subtle truncate">{vendor.company_name}</p>
              </div>
            )}
          </div>
          {!collapsed && (
            <>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="inline-flex items-center h-6 px-2 rounded-full bg-on-navy/10 text-caption text-on-navy-muted">
                  {staff.is_owner ? 'المالك' : ROLE_META[staff.role].label}
                </span>
                <SubscriptionBadge status={vendor.subscription_status} className="h-6 px-2" />
              </div>
              {vendor.subscription_status === 'trial' && trialDays !== null && (
                <p className="mt-2 text-caption font-normal text-on-navy-subtle tabular-nums">
                  {trialDays > 0 ? `${trialDays} أيام متبقية من التجربة` : 'انتهت التجربة'}
                </p>
              )}
            </>
          )}
        </div>

        {!staff.support && <SignOutButton collapsed={collapsed} />}

        <Link
          href="/admin"
          aria-label={collapsed ? 'وضع العرض: إدارة المنصة' : undefined}
          title={collapsed ? 'وضع العرض: إدارة المنصة' : undefined}
          className={cn(
            'flex h-11 items-center rounded-sm text-caption font-medium text-on-navy-subtle hover:text-on-navy hover:bg-on-navy/5 transition-colors duration-150',
            collapsed ? 'justify-center px-0' : 'gap-2 px-3'
          )}
        >
          <ShieldCheck size={16} />
          {!collapsed && 'وضع العرض: إدارة المنصة'}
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
      <header className="lg:hidden sticky top-0 z-40 bg-navy text-on-navy">
        <div className="h-14 px-4 flex items-center justify-between gap-4">
          <Link href="/" className="rounded-sm" aria-label="eCourier">
            <Logo variant="icon" tone="reversed" size="lg" decorative />
          </Link>
          <div className="flex items-center gap-1">
            <a
              href={`/v/${vendor.slug}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-2 px-2 text-caption text-on-navy-muted hover:text-on-navy"
            >
              صفحة التقديم <ExternalLink size={14} />
            </a>
            <button
              type="button"
              hidden={Boolean(staff.support)}
              onClick={() => void signOutStaff()}
              aria-label="تسجيل الخروج"
              title={`${staff.name} · ${staff.is_owner ? 'المالك' : ROLE_META[staff.role].label}`}
              className="inline-flex size-11 items-center justify-center rounded-sm text-on-navy-muted hover:text-on-navy hover:bg-on-navy/5"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </header>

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
