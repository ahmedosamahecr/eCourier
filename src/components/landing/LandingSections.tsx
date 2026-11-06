'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useScroll, useMotionValueEvent } from 'framer-motion';
import {
  ArrowDown,
  CalendarClock,
  ChevronDown,
  ClipboardCheck,
  GraduationCap,
  HandCoins,
  MapPinned,
  Menu,
  Phone,
  Radar,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import type { Vendor } from '@/types';
import { cn, formatCurrency } from '@/lib/utils';
import { calculateWeeklyEarnings } from '@/lib/calculator';
import { DURATION, EASE_OUT, fadeUp, staggerContainer } from '@/lib/motion';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Avatar, Reveal } from '@/components/ui/Primitives';
import { Button } from '@/components/ui/Button';
import { Pattern } from '@/components/ui/Pattern';
import { Wordmark } from '@/components/brand/Wordmark';
import { portalPaths } from '@/lib/portal/paths';

// Vendor pages run inside vendorThemeStyle(): `primary` here is the vendor's own color.

const navLinks = [
  { href: '#calculator', label: 'حاسبة الدخل' },
  { href: '#why', label: 'لماذا نحن' },
  { href: '#how', label: 'كيف تبدأ' },
  { href: '#faq', label: 'الأسئلة الشائعة' },
];

// ============================================================
// Header
// ============================================================
export function LandingHeader({ vendor }: { vendor: Vendor }) {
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
          <Avatar name={vendor.company_name} color={vendor.theme_color} size="md" className="rounded-sm" />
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
          <Button variant="ghost" size="sm" asChild>
            <Link href={portalPaths.login(vendor.slug)}>دخول المندوبين</Link>
          </Button>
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
              <Link href={portalPaths.login(vendor.slug)} className="flex items-center h-11 px-3 rounded-sm hover:bg-accent">
                دخول المندوبين
              </Link>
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
  zonesCount,
  activeCouriers,
}: {
  vendor: Vendor;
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
      {/* Sekka "route" pattern: the delivery path, at low contrast. */}
      <Pattern name="route" fade="bottom" className="text-navy/[0.07]" />
      <div className="relative max-w-6xl mx-auto px-5 pt-12 pb-20 lg:pt-20 lg:pb-28 grid grid-cols-1 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] gap-12 lg:gap-16 items-center">
        <motion.div variants={staggerContainer(0.08)} initial="hidden" animate="show">
          <motion.span
            variants={fadeUp}
            className="inline-flex items-center gap-2 h-8 rounded-full bg-primary-soft text-primary-strong px-3 text-caption mb-6"
          >
            <Radar size={14} /> نوظّف الآن في {zonesCount} {zonesCount === 1 ? 'منطقة' : 'مناطق'}
          </motion.span>
          <motion.h1 variants={fadeUp} className="text-h1 sm:text-display mb-6">
            اشتغل مندوب توصيل مع <span className="text-primary-strong">{vendor.company_name}</span>
          </motion.h1>
          <motion.p variants={fadeUp} className="text-body text-muted-foreground max-w-lg mb-8">
            دخل أسبوعي واضح من أول شيفت، مواعيد تناسبك، ومشرف يتابعك خطوة بخطوة حتى التفعيل.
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
    { label: 'أساسي', value: week.baseSalary, bar: 'bg-slate-300' },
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
      <div className="relative rounded-lg bg-navy text-white p-6 sm:p-8 shadow-lg overflow-hidden">
        <div className="absolute -top-16 -end-16 size-48 rounded-full bg-primary/25" aria-hidden />
        <div className="relative">
          <div className="flex items-center justify-between gap-3 mb-6">
            <span className="inline-flex items-center gap-2 text-caption text-slate-300">
              <Wallet size={14} /> أسبوع عمل نموذجي
            </span>
            <span className="text-caption font-normal text-slate-400">شيفتان × 6 أيام</span>
          </div>
          <p className="text-display tracking-tight tabular-nums">
            <AnimatedNumber value={week.totalWeekly} format={formatCurrency} duration={1.4} delay={0.4} />
          </p>
          <p className="text-small text-slate-300 mt-2">دخل أسبوعي تقديري</p>

          <div className="mt-8 space-y-4">
            {bars.map((b, i) => (
              <div key={b.label}>
                <div className="flex items-center justify-between text-caption mb-2">
                  <span className="font-normal text-slate-300">{b.label}</span>
                  <span className="font-bold tabular-nums">{formatCurrency(b.value)}</span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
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
          dark ? 'bg-white/10 text-white' : 'bg-primary-soft text-primary-strong'
        )}
      >
        {eyebrow}
      </span>
      <h2 className="text-h2 lg:text-h1">{title}</h2>
      {description && <p className={cn('mt-3 text-body', dark ? 'text-slate-300' : 'text-muted-foreground')}>{description}</p>}
    </Reveal>
  );
}

// ============================================================
// Why join — grounded in what the product actually delivers
// ============================================================
const features = [
  { icon: <Wallet size={20} />, title: 'دخل واضح من البداية', desc: 'سعر الشيفت والعمولة معلنان قبل أن تقدّم، بدون مفاجآت.' },
  { icon: <CalendarClock size={20} />, title: 'مواعيد مرنة', desc: 'اختر عدد الشيفتات والأيام التي تناسب ظروفك.' },
  { icon: <UserCheck size={20} />, title: 'مشرف مخصص لك', desc: 'شخص واحد تعرفه بالاسم ورقم الهاتف يتابعك حتى التفعيل.' },
  { icon: <Radar size={20} />, title: 'تتبع شفاف لطلبك', desc: 'تعرف مرحلة طلبك في أي وقت من بوابة المتابعة.' },
  { icon: <GraduationCap size={20} />, title: 'تدريب قبل أول شيفت', desc: 'جلسة قصيرة مع مشرفك تشرح لك التطبيق وطريقة العمل.' },
  { icon: <MapPinned size={20} />, title: 'منطقة قريبة منك', desc: 'تختار منطقة عملك المفضلة أثناء التقديم.' },
];

export function WhyJoinUs({ vendor }: { vendor: Vendor }) {
  return (
    <section id="why" className="py-20 lg:py-24 px-5 bg-card border-y">
      <div className="max-w-6xl mx-auto">
        <SectionIntro eyebrow="لماذا نحن" title={`لماذا تنضم إلى ${vendor.company_name}؟`} />
        <motion.div
          variants={staggerContainer(0.06)}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: '-10%' }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {features.map((f) => (
            <motion.div
              key={f.title}
              variants={fadeUp}
              whileHover={{ y: -4 }}
              className="rounded-md border bg-background p-6 shadow-xs hover:shadow-md transition-shadow duration-200 ease-out"
            >
              <div className="size-12 rounded-sm flex items-center justify-center mb-4 bg-primary-soft text-primary-strong">{f.icon}</div>
              <h3 className="text-h3 mb-2">{f.title}</h3>
              <p className="text-small text-muted-foreground">{f.desc}</p>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

// ============================================================
// How it works
// ============================================================
const steps = [
  { icon: <ClipboardCheck size={20} />, title: 'سجّل بياناتك', desc: 'الاسم والموبايل والرقم القومي، ثم صورة البطاقة من الموبايل.' },
  { icon: <UserCheck size={20} />, title: 'مراجعة وتعيين مشرف', desc: 'الفريق يراجع طلبك ويعيّن لك مشرفًا يتواصل معك.' },
  { icon: <GraduationCap size={20} />, title: 'المستندات والتدريب', desc: 'ترفع الرخصة والفيش من صفحة المتابعة، وتحضر جلسة التدريب.' },
  { icon: <Radar size={20} />, title: 'التفعيل وأول شيفت', desc: 'حالتك تتحول إلى «مفعّل» وتبدأ العمل.' },
];

export function HowItWorks() {
  return (
    <section id="how" className="relative py-20 lg:py-24 px-5 bg-navy text-white overflow-hidden">
      <div className="absolute -top-32 -start-20 size-96 rounded-full blur-3xl bg-primary/20" aria-hidden />
      <div className="max-w-6xl mx-auto relative">
        <SectionIntro
          dark
          eyebrow="كيف تبدأ"
          title="من الطلب إلى أول شيفت في 4 خطوات"
          description="كل خطوة تراها في بوابة المتابعة لحظة حدوثها."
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
          {steps.map((s, i) => (
            <Reveal key={s.title} delay={i * 0.1} className="relative">
              <div className="flex lg:flex-col lg:items-center lg:text-center gap-4">
                <div className="relative shrink-0">
                  <div className="size-14 rounded-md flex items-center justify-center shadow-md bg-primary text-primary-foreground">
                    {s.icon}
                  </div>
                  <span className="absolute -top-2 -end-2 size-6 rounded-full bg-white text-navy text-caption font-bold flex items-center justify-center tabular-nums">
                    {i + 1}
                  </span>
                </div>
                <div>
                  <h3 className="text-h3 mb-1">{s.title}</h3>
                  <p className="text-small text-slate-300 max-w-[220px]">{s.desc}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

// ============================================================
// FAQ
// ============================================================
const faqs = [
  {
    q: 'ما المستندات المطلوبة؟',
    a: 'صورة البطاقة الشخصية (الوجه والظهر) مطلوبة مع التقديم. قبل التفعيل تحتاج فيش جنائي حديث، ورخصة قيادة سارية إذا كانت مركبتك موتوسيكل أو سكوتر. ترفعها صورة من الموبايل أو ملف PDF.',
  },
  {
    q: 'لماذا تطلبون الرقم القومي؟',
    a: 'لنتأكد من هويتك وسنك. نقرأ منه تاريخ الميلاد والمحافظة تلقائيًا فلا تكتبها مرتين، ويجب ألا يقل السن عن 18 عامًا.',
  },
  { q: 'هل يوجد تدريب قبل البدء؟', a: 'نعم. بعد استلام المستندات يحدد لك مشرفك جلسة تدريب قصيرة قبل أول شيفت.' },
  {
    q: 'كيف أتابع حالة طلبي؟',
    a: 'من صفحة «تابع طلبك» باستخدام كود التقديم ورقم موبايلك وكلمة المرور التي اخترتها. ستظهر لك المرحلة الحالية ورقم مشرفك، وترفع منها أي مستند ناقص.',
  },
  { q: 'كيف ومتى أستلم أرباحي؟', a: 'الحاسبة تعرض الدخل الأسبوعي التقديري. طريقة الدفع ومواعيده يشرحها لك مشرفك عند التفعيل.' },
  { q: 'هل يمكنني تغيير منطقة العمل لاحقًا؟', a: 'نعم، تواصل مع مشرفك مباشرة وسيحدّث منطقتك حسب الاحتياج.' },
];

export function FaqSection() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="py-20 lg:py-24 px-5">
      <div className="max-w-3xl mx-auto">
        <SectionIntro eyebrow="الأسئلة الشائعة" title="كل ما تريد معرفته قبل التقديم" />
        <div className="space-y-3">
          {faqs.map((f, i) => {
            const isOpen = open === i;
            return (
              <Reveal key={f.q} delay={i * 0.04}>
                <div className={cn('rounded-md border bg-card transition-shadow duration-200 ease-out', isOpen && 'shadow-md')}>
                  <button
                    type="button"
                    onClick={() => setOpen(isOpen ? null : i)}
                    aria-expanded={isOpen}
                    aria-controls={`faq-${i}`}
                    className="w-full min-h-14 flex items-center justify-between gap-4 px-6 py-4 text-start text-body font-semibold rounded-md"
                  >
                    {f.q}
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
                        <p className="px-6 pb-5 text-small text-muted-foreground">{f.a}</p>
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
// Footer
// ============================================================
export function LandingFooter({ vendor }: { vendor: Vendor }) {
  return (
    <footer className="bg-navy text-slate-300 pt-16 pb-8 px-5">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-[1.4fr_1fr_1fr] gap-10 mb-10">
        <div>
          <div className="flex items-center gap-3 mb-3">
            <Avatar name={vendor.company_name} color={vendor.theme_color} size="md" className="rounded-sm" />
            <span className="text-body font-bold text-white">{vendor.company_name}</span>
          </div>
          <p className="text-small max-w-xs">نوظّف مناديب توصيل ونفعّلهم خلال أيام، بدخل أسبوعي واضح ومشرف يتابعك من أول يوم.</p>
        </div>
        <div>
          <h4 className="text-small font-bold text-white mb-2">روابط</h4>
          <ul className="text-small">
            {navLinks.map((l) => (
              <li key={l.href}>
                <a href={l.href} className="inline-flex min-h-11 items-center hover:text-white transition-colors duration-150">
                  {l.label}
                </a>
              </li>
            ))}
            <li>
              <Link
                href={`/v/${vendor.slug}/track`}
                className="inline-flex min-h-11 items-center hover:text-white transition-colors duration-150"
              >
                تابع طلبك
              </Link>
            </li>
            <li>
              <Link
                href={portalPaths.login(vendor.slug)}
                className="inline-flex min-h-11 items-center hover:text-white transition-colors duration-150"
              >
                دخول المندوبين
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <h4 className="text-small font-bold text-white mb-2">تواصل معنا</h4>
          <a
            href={`tel:${vendor.phone}`}
            className="inline-flex min-h-11 items-center gap-2 text-small hover:text-white transition-colors duration-150"
          >
            <Phone size={16} />{' '}
            <span dir="ltr" className="tabular-nums">
              {vendor.phone}
            </span>
          </a>
        </div>
      </div>
      <div className="max-w-6xl mx-auto border-t border-white/10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-caption font-normal text-slate-400">
        <span>
          © {new Date().getFullYear()} {vendor.company_name}
        </span>
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 rounded-sm hover:text-white transition-colors duration-150">
          بدعم من <Wordmark surface="dark" size="sm" />
        </Link>
      </div>
    </footer>
  );
}
