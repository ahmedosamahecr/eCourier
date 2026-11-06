import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { getVendorBySlug } from '@/lib/repository';
import { vendorThemeStyle } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const vendor = await getVendorBySlug(params.slug);
  if (!vendor) return { title: 'الصفحة غير موجودة' };
  return {
    title: { default: `بورتال المندوب | ${vendor.company_name}`, template: `%s | ${vendor.company_name}` },
    manifest: `/v/${vendor.slug}/portal/manifest.webmanifest`,
    icons: { apple: '/icons/apple-touch-icon.png' },
    appleWebApp: { capable: true, title: vendor.company_name, statusBarStyle: 'default' },
    robots: { index: false, follow: false },
  };
}

/** The installed app's status bar takes the vendor's color; the rest of the site keeps slate-50. */
export async function generateViewport({ params }: { params: { slug: string } }): Promise<Viewport> {
  const vendor = await getVendorBySlug(params.slug);
  return { themeColor: vendor?.theme_color ?? '#F8FAFC', width: 'device-width', initialScale: 1, viewportFit: 'cover' };
}

/** The portal lives inside the vendor's color scope, like the landing and tracking pages. */
export default async function PortalLayout({ params, children }: { params: { slug: string }; children: React.ReactNode }) {
  const vendor = await getVendorBySlug(params.slug);
  if (!vendor) notFound();
  return (
    <main className="min-h-screen bg-background" style={vendorThemeStyle(vendor.theme_color)}>
      {children}
    </main>
  );
}
