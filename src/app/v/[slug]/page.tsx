import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { unstable_noStore as noStore } from 'next/cache';
import { getApplicantsByVendor, getVendorBySlug, getZonesByVendor } from '@/lib/repository';
import { vendorThemeStyle } from '@/lib/utils';
import { EarningsCalculator } from '@/components/landing/EarningsCalculator';
import { ApplicationForm } from '@/components/landing/ApplicationForm';
import {
  LandingHeader,
  LandingHero,
  SectionIntro,
  WhyJoinUs,
  HowItWorks,
  FaqSection,
  LandingFooter,
} from '@/components/landing/LandingSections';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  noStore();
  const vendor = await getVendorBySlug(params.slug);
  if (!vendor) return { title: 'الصفحة غير موجودة' };
  return {
    title: `وظائف مناديب توصيل | ${vendor.company_name}`,
    description: `قدّم للعمل كمندوب توصيل مع ${vendor.company_name}. احسب دخلك المتوقع، ارفع مستنداتك من الموبايل، وتابع طلبك خطوة بخطوة.`,
  };
}

export default async function VendorLandingPage({ params }: { params: { slug: string } }) {
  noStore();
  const vendor = await getVendorBySlug(params.slug);
  if (!vendor) notFound();

  const [zones, applicants] = await Promise.all([getZonesByVendor(vendor.id), getApplicantsByVendor(vendor.id)]);
  const activeCouriers = applicants.filter((a) => a.status === 'activated').length;

  return (
    // The vendor's color drives the action color (buttons, focus, accents) on this page only.
    <main className="min-h-screen bg-background" style={vendorThemeStyle(vendor.theme_color)}>
      <LandingHeader vendor={vendor} />
      <LandingHero vendor={vendor} zonesCount={zones.length} activeCouriers={activeCouriers} />

      <section id="calculator" className="py-20 lg:py-24 px-5">
        <SectionIntro
          eyebrow="حاسبة الدخل"
          title="احسب دخلك قبل أن تقدّم"
          description="حرّك الشيفتات وأيام العمل وشاهد الرقم يتغير. الأرقام من إعدادات الشركة نفسها."
        />
        <EarningsCalculator settings={vendor.calculator_settings} />
      </section>

      <WhyJoinUs vendor={vendor} />
      <HowItWorks />

      <section id="apply" className="py-20 lg:py-24 px-5 bg-card border-y">
        <SectionIntro
          eyebrow="التقديم"
          title="قدّم في 4 خطوات قصيرة"
          description="اكتب رقمك القومي ونقرأ منه تاريخ ميلادك ومحافظتك، ثم صوّر بطاقتك من الموبايل. ستحصل على كود لمتابعة طلبك فور الإرسال."
        />
        <ApplicationForm vendor={vendor} zones={zones} />
      </section>

      <FaqSection />
      <LandingFooter vendor={vendor} />
    </main>
  );
}
