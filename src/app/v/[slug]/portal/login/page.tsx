import { notFound, redirect } from 'next/navigation';
import { getVendorBySlug } from '@/lib/repository';
import { getPortalSession } from '@/lib/portal/session';
import { portalPaths } from '@/lib/portal/paths';
import { PortalLoginForm } from '@/components/portal/PortalLoginForm';

export const metadata = { title: 'دخول المندوب' };

export default async function PortalLoginPage({ params, searchParams }: { params: { slug: string }; searchParams: { reason?: string } }) {
  const vendor = await getVendorBySlug(params.slug);
  if (!vendor) notFound();
  // Already signed in: straight to the portal.
  if (await getPortalSession(vendor.slug)) redirect(portalPaths.home(vendor.slug));
  const reason = searchParams.reason === 'expired' || searchParams.reason === 'logged-out' ? searchParams.reason : undefined;
  return <PortalLoginForm vendor={vendor} reason={reason} />;
}
