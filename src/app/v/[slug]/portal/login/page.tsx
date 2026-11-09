import { notFound, redirect } from 'next/navigation';
import { unstable_noStore as noStore } from 'next/cache';
import { getVendorBySlug } from '@/lib/repository';
import { getPortalSession } from '@/lib/portal/session';
import { portalPaths } from '@/lib/portal/paths';
import { tenantCanOperate } from '@/lib/platform/tenant-access';
import { getTenantEntitlements } from '@/lib/platform/entitlements-server';
import { PortalLoginForm } from '@/components/portal/PortalLoginForm';

export const metadata = { title: 'دخول المندوب' };

export default async function PortalLoginPage({ params, searchParams }: { params: { slug: string }; searchParams: { reason?: string } }) {
  noStore();
  const vendor = await getVendorBySlug(params.slug);
  if (!vendor || !tenantCanOperate(vendor)) notFound();
  const entitlements = await getTenantEntitlements(vendor.id);
  if (!entitlements.has('courier_portal')) notFound();
  const publicVendor = entitlements.has('custom_branding') ? vendor : { ...vendor, logo_url: null, logo_file_id: null };
  // Already signed in: straight to the portal.
  if (await getPortalSession(vendor.slug)) redirect(portalPaths.home(vendor.slug));
  const reason = searchParams.reason === 'expired' || searchParams.reason === 'logged-out' ? searchParams.reason : undefined;
  return <PortalLoginForm vendor={publicVendor} reason={reason} />;
}
