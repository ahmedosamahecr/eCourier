import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getVendorBySlug } from '@/lib/repository';
import { vendorThemeStyle } from '@/lib/utils';
import { TrackingPortal } from '@/components/landing/TrackingPortal';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const vendor = await getVendorBySlug(params.slug);
  return { title: vendor ? `متابعة طلبك | ${vendor.company_name}` : 'الصفحة غير موجودة' };
}

export default async function TrackPage({
  params,
  searchParams,
}: {
  params: { slug: string };
  searchParams: { code?: string };
}) {
  const vendor = await getVendorBySlug(params.slug);
  if (!vendor) notFound();

  return (
    <main className="min-h-screen bg-background" style={vendorThemeStyle(vendor.theme_color)}>
      <TrackingPortal vendor={vendor} initialCode={searchParams.code ?? ''} />
    </main>
  );
}
