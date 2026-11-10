import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { unstable_noStore as noStore } from 'next/cache';
import { getVendorBySlug } from '@/lib/repository';
import { tenantCanOperate } from '@/lib/platform/tenant-access';
import { getTenantEntitlements } from '@/lib/platform/entitlements-server';
import { vendorThemeStyle } from '@/lib/utils';
import { TrackingPortal } from '@/components/landing/TrackingPortal';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  noStore();
  const vendor = await getVendorBySlug(params.slug);
  return { title: vendor && tenantCanOperate(vendor) ? `متابعة طلبك | ${vendor.company_name}` : 'الصفحة غير موجودة' };
}

export default async function TrackPage({
  params,
  searchParams,
}: {
  params: { slug: string };
  searchParams: { code?: string };
}) {
  noStore();
  const vendor = await getVendorBySlug(params.slug);
  if (!vendor || !tenantCanOperate(vendor)) notFound();
  const entitlements = await getTenantEntitlements(vendor.id);
  const publicVendor = entitlements.has('custom_branding') ? vendor : { ...vendor, logo_url: null, logo_file_id: null };

  return (
    <main className="min-h-screen bg-background" style={vendorThemeStyle(vendor.theme_color)}>
      <TrackingPortal vendor={publicVendor} initialCode={searchParams.code ?? ''} />
    </main>
  );
}
