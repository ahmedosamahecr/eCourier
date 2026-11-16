'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useScroll, useMotionValueEvent } from 'framer-motion';
import {
  ArrowDown,
  CalendarClock,
  ChevronDown,
  HandCoins,
  Menu,
  Phone,
  Radar,
  Wallet,
  X,
} from 'lucide-react';
import type { LandingContent, LandingCustomSection, Vendor } from '@/types';
import { cn, formatCurrency } from '@/lib/utils';
import { calculateWeeklyEarnings } from '@/lib/calculator';
import { DURATION, EASE_OUT, fadeUp, staggerContainer } from '@/lib/motion';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Reveal } from '@/components/ui/Primitives';
import { Button } from '@/components/ui/Button';
import { Pattern } from '@/components/ui/Pattern';
import { Logo } from '@/components/brand/Logo';
import { TenantBrandMark } from '@/components/brand/TenantBrandMark';
import { portalPaths } from '@/lib/portal/paths';
import { companyText } from '@/lib/landing/content';
import { LANDING_ICON_COMPONENTS } from './landing-icons';

// Vendor pages run inside vendorThemeProps(): `primary` here is the vendor's own color.

function CompanyTitle({ template, company }: { template: string; company: string }) {
  const marker = '{company}';
  const index = template.indexOf(marker);
  if (index < 0) return <>{template}</>;
  return (
    <>
      {template.slice(0, index)}
      <span className="text-primary-strong">{company}</span>
      {template.slice(index + marker.length).replaceAll(marker, company)}
    </>
  );
}

// ============================================================
// Header
// ============================================================
export function LandingHeader({ vendor, courierPortal, navLinks }: { vendor: Vendor; courierPortal: boolean; navLinks: { href: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { scrollY } = useScroll();
  useMotionValueEvent(scrollY, 'change', (y) => setScrolled(y > 12));

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener('resize', close);
    return () => window.removeEventListener('resize', close);
  }, [open]);

  return (
    <header
      className={cn(
        'sticky top-0 z-40 border-b transition-[background-color,box-shadow,border-color] duration-200 ease-out',
        scrolled || open ? 'bg-card/90 backdrop-blur-md shadow-xs border-border' : 'bg-transparent border-transparent'
      )}
    >
      <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
        <a href="#top" className="flex items-center gap-3 min-w-0 rounded-sm">
          <TenantBrandMark vendor={vendor} size="md" />
          <span className="text-body font-bold truncate">{vendor.company_name}</span>
        </a>

        <nav className="hidden lg:flex items-center gap-8 text-small font-medium text-muted-foreground">
          {navLinks.map((l) => (
            <a key={l.href} href={l.href} className="hover:text-foreground transition-colors duration-150">
              {l.label}
            </a>
          ))}
        </nav>

        <div className="hidden lg:flex items-center gap-2">
          <Button variant="ghost" size="sm" asChild>
            <Link href={`/v/${vendor.slug}/track`}>تابع طلبك</Link>
          </Button>
          {courierPortal && (
            <Button variant="ghost" size="sm" asChild>
              <Link href={portalPaths.login(vendor.slug)}>دخول المندوبين</Link>
            </Button>
          )}
          <Button size="sm" asChild>
            <a href="#apply">قدّم الآن</a>
          </Button>
        </div>

        <button
          type="button"
          className="lg:hidden size-11 rounded-sm flex items-center justify-center hover:bg-accent transition-colors duration-150"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={open ? 'إغلاق القائمة' : 'فتح القائمة'}
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: DURATION.base, ease: EASE_OUT }}
            className="lg:hidden overflow-hidden bg-card border-t"
          >
            <div className="px-5 py-4 flex flex-col gap-1 text-small font-medium">
              {navLinks.map((l) => (
                <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="flex items-center h-11 px-3 rounded-sm hover:bg-accent">
                  {l.label}
                </a>
              ))}
              <Link href={`/v/${vendor.slug}/track`} className="flex items-center h-11 px-3 rounded-sm hover:bg-accent">
                تابع طلبك
              </Link>
              {courierPortal && (
                <Link href={portalPaths.login(vendor.slug)} className="flex items-center h-11 px-3 rounded-sm hover:bg-accent">
                  دخول المندوبين
                </Link>
              )}
              <Button asChild className="mt-2 w-full">
                <a href="#apply" onClick={() => setOpen(false)}>
                  قدّم الآن
                </a>
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

// ============================================================
// Hero
// ============================================================
export function LandingHero({
  vendor,
  content,
  zonesCount,
  activeCouriers,
}: {
  vendor: Vendor;
  content: LandingContent['hero'];
  zonesCount: number;
  activeCouriers: number;
}) {
  const s = vendor.calculator_settings;

  return (
    <section id="top" className="relative overflow-hidden -mt-16 pt-16">
      <div
        className="absolute inset-x-0 top-0 h-[560px] pointer-events-none"
        style={{ background: 'radial-gradient(60% 50% at 70% 20%, hsl(var(--primary) / 0.14), transparent 70%)' }}
        aria-hidden
      />
      {/* Route pattern: the delivery path, at low contrast. */}
      <Pattern name="route" fade="bottom" className="text-navy/[0.07]" />
      <div className="relative max-w-6xl mx-auto px-5 pt-12 pb-20 lg:pt-20 lg:pb-28 grid grid-cols-1 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] gap-12 lg:gap-16 items-center">
        <motion.div variants={staggerContainer(0.08)} initial="hidden" animate="show">
          <motion.span
            variants={fadeUp}
            className="inline-flex items-center gap-2 h-8 rounded-full bg-primary-soft text-primary-strong px-3 text-caption mb-6"
          >
            <Radar size={14} /> نوظّف الآن في {zonesCount} {zonesCount === 1 ? 'منطقة' : 'مناطق'}
          </motion.span>
          <motion.h1 variants={fadeUp} className="text-h1 sm:text-display mb-6 whitespace-pre-line">
            <CompanyTitle template={content.title} company={vendor.company_name} />
          </motion.h1>
          <motion.p variants={fadeUp} className="text-body text-muted-foreground max-w-lg mb-8 whitespace-pre-line">
            {content.subtitle}
          </motion.p>
          <motion.div variants={fadeUp} className="flex flex-wrap gap-3">
            <Button size="lg" asChild>
              <a href="#apply">قدّم طلبك الآن</a>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <a href="#calculator">
                احسب دخلك <ArrowDown size={16} />
              </a>
            </Button>
          </motion.div>

          <motion.dl variants={fadeUp} className="mt-12 grid grid-cols-3 gap-5 max-w-md">
            <HeroStat value={activeCouriers} label="مندوب مفعّل معنا" />
            <HeroStat value={s.base_shift_rate} label="ج.م لكل شيفت" />
            <HeroStat value={zonesCount} label="مناطق خدمة" />
          </motion.dl>
        </motion.div>

        <EarningsPreview vendor={vendor} />
      </div>
    </section>
  );
}

function HeroStat({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <dt className="sr-only">{label}</dt>
      <dd className="text-h1 tracking-tight">
        <AnimatedNumber value={value} />
      </dd>
      <dd className="text-caption font-normal text-muted-foreground mt-1">{label}</dd>
    </div>
  );
}

/** Navy card showing a realistic week, computed from the vendor's own settings. */
function EarningsPreview({ vendor }: { vendor: Vendor }) {
  const s = vendor.calculator_settings;
  const week = calculateWeeklyEarnings(2, 6, s);
  const share = (v: number) => (week.totalWeekly > 0 ? (v / week.totalWeekly) * 100 : 0);
  const bars = [
    { label: 'أساسي', value: week.baseSalary, bar: 'bg-on-navy-muted' },
    { label: 'عمولة الطلبات', value: week.orderBonus, bar: 'bg-primary' },
    { label: 'بونص الذروة', value: week.peakBonus, bar: 'bg-teal-bright' },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 28 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: EASE_OUT, delay: 0.15 }}
      className="relative mx-auto w-full max-w-md"
    >
      <div className="absolute -inset-6 rounded-lg bg-primary/20 blur-3xl" aria-hidden />
      <div className="relative rounded-lg bg-navy text-on-navy p-6 sm:p-8 shadow-lg overflow-hidden">
        <div className="absolute -top-16 -end-16 size-48 rounded-full bg-primary/25" aria-hidden />
        <div className="relative">
          <div className="flex items-center justify-between gap-3 mb-6">
            <span className="inline-flex items-center gap-2 text-caption text-on-navy-muted">
              <Wallet size={14} /> أسبوع عمل نموذجي
            </span>
            <span className="text-caption font-normal text-on-navy-subtle">شيفتان × 6 أيام</span>
          </div>
          <p className="text-display tracking-tight tabular-nums">
            <AnimatedNumber value={week.totalWeekly} format={formatCurrency} duration={1.4} delay={0.4} />
          </p>
          <p className="text-small text-on-navy-muted mt-2">دخل أسبوعي تقديري</p>

          <div className="mt-8 space-y-4">
            {bars.map((b, i) => (
              <div key={b.label}>
                <div className="flex items-center justify-between text-caption mb-2">
                  <span className="font-normal text-on-navy-muted">{b.label}</span>
                  <span className="font-bold tabular-nums">{formatCurrency(b.value)}</span>
                </div>
                <div className="h-2 rounded-full bg-on-navy/10 overflow-hidden">
                  <motion.div
                    className={cn('h-full rounded-full', b.bar)}
                    initial={{ width: 0 }}
                    animate={{ width: `${share(b.value)}%` }}
                    transition={{ duration: 1, delay: 0.6 + i * 0.12, ease: EASE_OUT }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <FloatingBadge
        className="-top-4 -start-3 sm:-start-8"
        delay={0.9}
        icon={<HandCoins size={16} />}
        label={`${formatCurrency(s.per_order_bonus)} عمولة لكل طلب`}
      />
      <FloatingBadge className="-bottom-4 -end-3 sm:-end-6" delay={1.1} icon={<CalendarClock size={16} />} label="دفع أسبوعي" />
    </motion.div>
  );
}

function FloatingBadge({
  icon,
  label,
  className,
  delay,
}: {
  icon: React.ReactNode;
  label: string;
  className?: string;
  delay: number;
}) {
  // Outer layer owns the entrance (framer transform); inner layer owns the idle float (CSS transform),
  // so the two transforms never overwrite each other.
  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay, duration: DURATION.slow, ease: EASE_OUT }}
      className={cn('absolute', className)}
    >
      <div className="rounded-md border bg-card shadow-md px-4 py-3 flex items-center gap-2 text-caption font-bold whitespace-nowrap animate-float">
        <span className="size-8 rounded-sm flex items-center justify-center bg-primary-soft text-primary-strong">{icon}</span>
        {label}
      </div>
    </motion.div>
  );
}

// ============================================================
// Section intro
// ============================================================
export function SectionIntro({
  eyebrow,
  title,
  description,
  dark = false,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  dark?: boolean;
}) {
  return (
    <Reveal className="text-center max-w-2xl mx-auto mb-12">
      <span
        className={cn(
          'inline-flex items-center h-7 rounded-full px-3 text-caption mb-3',
          dark ? 'bg-on-navy/10 text-on-navy' : 'bg-primary-soft text-primary-strong'
        )}
      >
        {eyebrow}
      </span>
      <h2 className="text-h2 lg:text-h1">{title}</h2>
      {description && <p className={cn('mt-3 text-body', dark ? 'text-on-navy-muted' : 'text-muted-foreground')}>{description}</p>}
    </Reveal>
  );
}

// ============================================================
// Why join — grounded in what the product actually delivers
// ============================================================
export function WhyJoinUs({ vendor, content }: { vendor: Vendor; content: LandingContent['why_join_us'] }) {
  return (
    <section id="why" className="py-20 lg:py-24 px-5 bg-card border-y">
      <div className="max-w-6xl mx-auto">
        <SectionIntro eyebrow="لماذا نحن" title={companyText(content.title, vendor.company_name)} />
        <motion.div
          variants={staggerContainer(0.06)}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: '-10%' }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {content.items.map((feature) => {
            const Icon = LANDING_ICON_COMPONENTS[feature.icon];
            return (
            <motion.div
              key={feature.title}
              variants={fadeUp}
              whileHover={{ y: -4 }}
              className="rounded-md border bg-background p-6 shadow-xs hover:shadow-md transition-shadow duration-200 ease-out"
            >
              <div className="size-12 rounded-sm flex items-center justify-center mb-4 bg-primary-soft text-primary-strong"><Icon size={20} /></div>
              <h3 className="text-h3 mb-2">{feature.title}</h3>
              <p className="text-small text-muted-foreground whitespace-pre-line">{feature.description}</p>
            </motion.div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}

// ============================================================
// How it works
// ============================================================
export function HowItWorks({ content }: { content: LandingContent['how_it_works'] }) {
  return (
    <section id="how" className="relative py-20 lg:py-24 px-5 bg-navy text-on-navy overflow-hidden">
      <div className="absolute -top-32 -start-20 size-96 rounded-full blur-3xl bg-primary/20" aria-hidden />
      <div className="max-w-6xl mx-auto relative">
        <SectionIntro
          dark
          eyebrow="كيف تبدأ"
          title={content.title}
          description={content.description}
        />
        <div className="relative grid grid-cols-1 lg:grid-cols-4 gap-6">
          <motion.div
            className="hidden lg:block absolute top-7 inset-x-[12%] h-px origin-right"
            style={{ background: 'linear-gradient(to left, hsl(var(--primary) / 0.9), hsl(var(--primary) / 0.15))' }}
            initial={{ scaleX: 0 }}
            whileInView={{ scaleX: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 1.2, ease: EASE_OUT }}
            aria-hidden
          />
          {content.steps.map((step, i) => {
            const Icon = LANDING_ICON_COMPONENTS[step.icon];
            return (
            <Reveal key={step.title} delay={i * 0.1} className="relative">
              <div className="flex lg:flex-col lg:items-center lg:text-center gap-4">
                <div className="relative shrink-0">
                  <div className="size-14 rounded-md flex items-center justify-center shadow-md bg-primary text-primary-foreground">
                    <Icon size={20} />
                  </div>
                  <span className="absolute -top-2 -end-2 size-6 rounded-full bg-on-navy text-navy text-caption font-bold flex items-center justify-center tabular-nums">
                    {i + 1}
                  </span>
                </div>
                <div>
                  <h3 className="text-h3 mb-1">{step.title}</h3>
                  <p className="text-small text-on-navy-muted max-w-[220px] whitespace-pre-line">{step.description}</p>
                </div>
              </div>
            </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ============================================================
// FAQ
// ============================================================
export function FaqSection({ content }: { content: LandingContent['faq'] }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="py-20 lg:py-24 px-5">
      <div className="max-w-3xl mx-auto">
        <SectionIntro eyebrow="الأسئلة الشائعة" title={content.title} />
        <div className="space-y-3">
          {content.items.map((faq, i) => {
            const isOpen = open === i;
            return (
              <Reveal key={faq.question} delay={i * 0.04}>
                <div className={cn('rounded-md border bg-card transition-shadow duration-200 ease-out', isOpen && 'shadow-md')}>
                  <button
                    type="button"
                    onClick={() => setOpen(isOpen ? null : i)}
                    aria-expanded={isOpen}
                    aria-controls={`faq-${i}`}
                    className="w-full min-h-14 flex items-center justify-between gap-4 px-6 py-4 text-start text-body font-semibold rounded-md"
                  >
                    {faq.question}
                    <motion.span
                      animate={{ rotate: isOpen ? 180 : 0 }}
                      transition={{ duration: DURATION.base }}
                      className="shrink-0 text-muted-foreground"
                    >
                      <ChevronDown size={18} />
                    </motion.span>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        id={`faq-${i}`}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: DURATION.base, ease: EASE_OUT }}
                        className="overflow-hidden"
                      >
                        <p className="px-6 pb-5 text-small text-muted-foreground whitespace-pre-line">{faq.answer}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ============================================================
// Custom plain-text section
// ============================================================
export function CustomSection({ section }: { section: LandingCustomSection }) {
  return (
    <section id={`custom-${section.id}`} className="py-20 lg:py-24 px-5 bg-card border-y">
      <div className="max-w-6xl mx-auto">
        <SectionIntro eyebrow="من الشركة" title={section.title} description={section.description} />
        {section.items.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {section.items.map((item, index) => (
              <Reveal key={`${item.title}-${index}`} delay={index * 0.05} className="rounded-md border bg-background p-6 shadow-xs">
                <h3 className="text-h3 mb-2">{item.title}</h3>
                <p className="text-small text-muted-foreground whitespace-pre-line">{item.description}</p>
              </Reveal>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

// ============================================================
// Footer
// ============================================================
export function LandingFooter({ vendor, courierPortal, navLinks }: { vendor: Vendor; courierPortal: boolean; navLinks: { href: string; label: string }[] }) {
  return (
    <footer className="bg-navy text-on-navy-muted pt-16 pb-8 px-5">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-[1.4fr_1fr_1fr] gap-10 mb-10">
        <div>
          <div className="flex items-center gap-3 mb-3">
            <TenantBrandMark vendor={vendor} size="md" />
            <span className="text-body font-bold text-on-navy">{vendor.company_name}</span>
          </div>
          <p className="text-small max-w-xs">نوظّف مناديب توصيل ونفعّلهم خلال أيام، بدخل أسبوعي واضح ومشرف يتابعك من أول يوم.</p>
        </div>
        <div>
          <h4 className="text-small font-bold text-on-navy mb-2">روابط</h4>
          <ul className="text-small">
            {navLinks.map((l) => (
              <li key={l.href}>
                <a href={l.href} className="inline-flex min-h-11 items-center hover:text-on-navy transition-colors duration-150">
                  {l.label}
                </a>
              </li>
            ))}
            <li>
              <Link
                href={`/v/${vendor.slug}/track`}
                className="inline-flex min-h-11 items-center hover:text-on-navy transition-colors duration-150"
              >
                تابع طلبك
              </Link>
            </li>
            {courierPortal && (
              <li>
                <Link
                  href={portalPaths.login(vendor.slug)}
                  className="inline-flex min-h-11 items-center hover:text-on-navy transition-colors duration-150"
                >
                  دخول المندوبين
                </Link>
              </li>
            )}
          </ul>
        </div>
        <div>
          <h4 className="text-small font-bold text-on-navy mb-2">تواصل معنا</h4>
          <a
            href={`tel:${vendor.phone}`}
            className="inline-flex min-h-11 items-center gap-2 text-small hover:text-on-navy transition-colors duration-150"
          >
            <Phone size={16} />{' '}
            <span dir="ltr" className="tabular-nums">
              {vendor.phone}
            </span>
          </a>
        </div>
      </div>
      <div className="max-w-6xl mx-auto border-t border-on-navy/10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-caption font-normal text-on-navy-subtle">
        <span>
          © {new Date().getFullYear()} {vendor.company_name}
        </span>
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 rounded-sm hover:text-on-navy transition-colors duration-150" aria-label="بدعم من eCourier">
          <span>بدعم من</span>
          <Logo variant="horizontal" tone="reversed" size="sm" decorative />
        </Link>
      </div>
    </footer>
  );
}
