import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { unstable_noStore as noStore } from 'next/cache';
import { getApplicantsByVendor, getVendorBySlug, getZonesByVendor } from '@/lib/repository';
import { tenantCanOperate } from '@/lib/platform/tenant-access';
import { getTenantEntitlements } from '@/lib/platform/entitlements-server';
import { vendorThemeStyle } from '@/lib/utils';
import { navLinksFor, resolveLandingContent } from '@/lib/landing/content';
import { EarningsCalculator } from '@/components/landing/EarningsCalculator';
import { ApplicationForm } from '@/components/landing/ApplicationForm';
import {
  LandingHeader,
  LandingHero,
  SectionIntro,
  WhyJoinUs,
  HowItWorks,
  FaqSection,
  CustomSection,
  LandingFooter,
} from '@/components/landing/LandingSections';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  noStore();
  const vendor = await getVendorBySlug(params.slug);
  if (!vendor || !tenantCanOperate(vendor)) return { title: 'الصفحة غير موجودة' };
  return {
    title: `وظائف مناديب توصيل | ${vendor.company_name}`,
    description: `قدّم للعمل كمندوب توصيل مع ${vendor.company_name}. احسب دخلك المتوقع، ارفع مستنداتك من الموبايل، وتابع طلبك خطوة بخطوة.`,
  };
}

export default async function VendorLandingPage({ params }: { params: { slug: string } }) {
  noStore();
  const vendor = await getVendorBySlug(params.slug);
  if (!vendor || !tenantCanOperate(vendor)) notFound();

  const [zones, applicants, entitlements] = await Promise.all([getZonesByVendor(vendor.id), getApplicantsByVendor(vendor.id), getTenantEntitlements(vendor.id)]);
  const publicVendor = entitlements.has('custom_branding') ? vendor : { ...vendor, logo_url: null, logo_file_id: null };
  const content = resolveLandingContent(vendor.landing_content);
  const navLinks = navLinksFor(content);
  const activeCouriers = applicants.filter((a) => a.status === 'activated').length;

  return (
    // The vendor's color drives the action color (buttons, focus, accents) on this page only.
    <main className="min-h-screen bg-background" style={vendorThemeStyle(vendor.theme_color)}>
      <LandingHeader vendor={publicVendor} courierPortal={entitlements.has('courier_portal')} navLinks={navLinks} />
      <LandingHero vendor={publicVendor} content={content.hero} zonesCount={zones.length} activeCouriers={activeCouriers} />

      {content.sections_order.map((key) => {
        switch (key) {
          case 'calculator':
            return (
              <section key={key} id="calculator" className="py-20 lg:py-24 px-5">
                <SectionIntro eyebrow="حاسبة الدخل" title="احسب دخلك قبل أن تقدّم" description="حرّك الشيفتات وأيام العمل وشاهد الرقم يتغير. الأرقام من إعدادات الشركة نفسها." />
                <EarningsCalculator settings={vendor.calculator_settings} />
              </section>
            );
          case 'why':
            return <WhyJoinUs key={key} vendor={publicVendor} content={content.why_join_us} />;
          case 'how':
            return <HowItWorks key={key} content={content.how_it_works} />;
          case 'apply':
            return (
              <section key={key} id="apply" className="py-20 lg:py-24 px-5 bg-card border-y">
                <SectionIntro eyebrow="التقديم" title="قدّم في 4 خطوات قصيرة" description="اكتب رقمك القومي ونقرأ منه تاريخ ميلادك ومحافظتك، ثم صوّر بطاقتك من الموبايل. ستحصل على كود لمتابعة طلبك فور الإرسال." />
                <ApplicationForm vendor={publicVendor} zones={zones} />
              </section>
            );
          case 'faq':
            return <FaqSection key={key} content={content.faq} />;
          default: {
            const custom = content.custom_sections.find((section) => `custom:${section.id}` === key);
            return custom ? <CustomSection key={key} section={custom} /> : null;
          }
        }
      })}

      <LandingFooter vendor={publicVendor} courierPortal={entitlements.has('courier_portal')} navLinks={navLinks} />
    </main>
  );
}
