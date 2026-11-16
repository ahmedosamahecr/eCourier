import Link from 'next/link';
import type { ReactNode } from 'react';
import type { PortalApplicant, Vendor } from '@/types';
import { portalPaths } from '@/lib/portal/paths';
import { Avatar } from '@/components/ui/Primitives';
import { TenantBrandMark } from '@/components/brand/TenantBrandMark';
import { Logo } from '@/components/brand/Logo';
import { PortalNav } from './PortalNav';

/**
 * The courier portal frame: a compact vendor header, the page body, and the four-tab bottom
 * navigation. Mobile first (couriers open it from the phone, installed as a PWA).
 */
export function PortalShell({ vendor, applicant, children }: { vendor: Vendor; applicant: PortalApplicant; children: ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 bg-card/90 backdrop-blur border-b">
        <div className="max-w-2xl mx-auto px-5 h-14 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <Link href={portalPaths.home(vendor.slug)} className="flex items-center gap-3 min-w-0 rounded-sm">
              <TenantBrandMark vendor={vendor} size="sm" />
              <span className="min-w-0 leading-tight">
                <span className="block text-small font-bold truncate">{vendor.company_name}</span>
                <span className="block text-caption font-normal text-muted-foreground">بورتال المندوب</span>
              </span>
            </Link>
            <span className="shrink-0 border-s ps-2" aria-label="مدعوم من eCourier">
              <Logo variant="icon" size="md" decorative />
            </span>
          </div>
          <Link href={portalPaths.account(vendor.slug)} aria-label="حسابي" className="flex items-center gap-2 rounded-sm min-h-11">
            <span className="hidden sm:block text-small font-medium truncate max-w-40">{applicant.full_name}</span>
            <Avatar name={applicant.full_name} size="sm" />
          </Link>
        </div>
      </header>
      <div className="flex-1 w-full max-w-2xl mx-auto px-5 py-6 pb-28">{children}</div>
      <PortalNav slug={vendor.slug} />
    </div>
  );
}

/** Page title block inside the portal. */
export function PortalHeading({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 mb-6">
      <div>
        <h1 className="text-h2">{title}</h1>
        {description && <p className="text-small text-muted-foreground mt-1">{description}</p>}
      </div>
      {action}
    </div>
  );
}
