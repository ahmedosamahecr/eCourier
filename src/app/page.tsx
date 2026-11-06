import { getAllApplicants, getVendors } from '@/lib/repository';
import { HomeHero, HomeModules, HomeFlow, HomeFooter, HomeNav, type PreviewColumn } from '@/components/home/HomeSections';
import type { ApplicantStatus } from '@/types';

// Reads the in-memory repository, so render per request instead of freezing build-time numbers.
export const dynamic = 'force-dynamic';

const PREVIEW_STAGES: ApplicantStatus[] = ['new', 'screening', 'activated'];

export default async function HomePage() {
  const [vendors, applicants] = await Promise.all([getVendors(), getAllApplicants()]);
  const demoVendor = vendors[0];
  const slug = demoVendor?.slug ?? 'fast-delivery';

  const demoApplicants = applicants.filter((a) => a.vendor_id === demoVendor?.id);
  const preview: PreviewColumn[] = PREVIEW_STAGES.map((status) => {
    const inStage = demoApplicants.filter((a) => a.status === status);
    return { status, total: inStage.length, names: inStage.slice(0, 3).map((a) => a.full_name) };
  });

  return (
    <main className="min-h-screen">
      <HomeNav demoSlug={slug} />
      <HomeHero
        stats={{
          vendors: vendors.length,
          applicants: applicants.length,
          activated: applicants.filter((a) => a.status === 'activated').length,
        }}
        demoSlug={slug}
        companyName={demoVendor?.company_name ?? ''}
        preview={preview}
      />
      <HomeModules demoSlug={slug} />
      <HomeFlow />
      <HomeFooter />
    </main>
  );
}
