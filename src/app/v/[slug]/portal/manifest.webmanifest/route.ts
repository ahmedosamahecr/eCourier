import { NextResponse } from 'next/server';
import { unstable_noStore as noStore } from 'next/cache';
import { getVendorBySlug } from '@/lib/repository';
import { portalPaths } from '@/lib/portal/paths';
import { tenantCanOperate } from '@/lib/platform/tenant-access';
import { getTenantEntitlements } from '@/lib/platform/entitlements-server';

export const dynamic = 'force-dynamic';

/**
 * GET /v/[slug]/portal/manifest.webmanifest — one web app manifest per vendor, so the installed
 * app carries the vendor's name and color and opens straight on their portal.
 */
export async function GET(_req: Request, { params }: { params: { slug: string } }) {
  noStore();
  const vendor = await getVendorBySlug(params.slug);
  if (!vendor || !tenantCanOperate(vendor)) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const entitlements = await getTenantEntitlements(vendor.id);
  if (!entitlements.has('courier_portal')) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const manifest = {
    id: portalPaths.home(vendor.slug),
    name: `${vendor.company_name} · بورتال المندوب`,
    short_name: vendor.company_name.length <= 12 ? vendor.company_name : 'بورتال المندوب',
    description: 'حساباتك الأسبوعية، خدماتك، ومستنداتك في مكان واحد.',
    lang: 'ar',
    dir: 'rtl',
    start_url: portalPaths.home(vendor.slug),
    scope: portalPaths.home(vendor.slug),
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#EEF1F7',
    theme_color: vendor.theme_color,
    icons: [
      { src: '/icons/ecourier-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/ecourier-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/ecourier-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'الحسابات', url: portalPaths.earnings(vendor.slug), icons: [{ src: '/icons/ecourier-192.png', sizes: '192x192' }] },
      ...(entitlements.has('optional_services') ? [{ name: 'الخدمات', url: portalPaths.services(vendor.slug), icons: [{ src: '/icons/ecourier-192.png', sizes: '192x192' }] }] : []),
    ],
  };
  return NextResponse.json(manifest, {
    headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
