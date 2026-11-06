'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  BadgeCheck,
  ClipboardList,
  KanbanSquare,
  LayoutDashboard,
  ShieldCheck,
  Smartphone,
  Users,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Reveal } from '@/components/ui/Primitives';
import { Pattern } from '@/components/ui/Pattern';
import { StatusDot } from '@/components/ui/Badge';
import { Wordmark } from '@/components/brand/Wordmark';
import { DURATION, EASE_OUT, fadeUp, staggerContainer } from '@/lib/motion';
import { BRAND_NAME, STATUS_META } from '@/lib/constants';
import { cn } from '@/lib/utils';
import type { ApplicantStatus } from '@/types';

// ============================================================
// Nav
// ============================================================
export function HomeNav({ demoSlug }: { demoSlug: string }) {
  return (
    <header className="sticky top-0 z-40 bg-card/85 backdrop-blur-md border-b">
      <div className="container h-16 flex items-center justify-between gap-6">
        <Link href="/" className="rounded-sm">
          <Wordmark />
        </Link>
        <nav className="hidden lg:flex items-center gap-8 text-small font-medium text-muted-foreground">
          <a href="#modules" className="hover:text-foreground transition-colors duration-150">
            الموديولات
          </a>
          <a href="#flow" className="hover:text-foreground transition-colors duration-150">
            كيف يعمل
          </a>
          <Link href={`/v/${demoSlug}`} className="hover:text-foreground transition-colors duration-150">
            صفحة تقديم تجريبية
          </Link>
        </nav>
        <Button asChild size="sm" variant="secondary">
          <Link href="/dashboard">افتح لوحة الشركة</Link>
        </Button>
      </div>
    </header>
  );
}

// ============================================================
// Hero
// ============================================================
export interface PreviewColumn {
  status: ApplicantStatus;
  total: number;
  names: string[];
}

export function HomeHero({
  stats,
  demoSlug,
  companyName,
  preview,
}: {
  stats: { vendors: number; applicants: number; activated: number };
  demoSlug: string;
  companyName: string;
  preview: PreviewColumn[];
}) {
  return (
    <section className="relative overflow-hidden bg-card border-b">
      {/* Sekka "grid" pattern: the city map, at low contrast. */}
      <Pattern name="grid" fade="radial" className="text-navy/[0.07]" />
      <div className="container relative pt-16 pb-20 lg:pt-24 lg:pb-28 grid grid-cols-1 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] gap-16 items-center">
        <motion.div variants={staggerContainer(0.08)} initial="hidden" animate="show">
          <motion.span
            variants={fadeUp}
            className="inline-flex items-center gap-2 h-8 rounded-full bg-brand-soft text-brand-strong px-3 text-caption mb-6"
          >
            <Zap size={14} /> منصة توظيف لشركات التوصيل
          </motion.span>
          <motion.h1 variants={fadeUp} className="text-h1 sm:text-display mb-6">
            وظّف مناديبك أسرع،
            <br />
            <span className="text-brand">من أول طلب حتى التفعيل.</span>
          </motion.h1>
          <motion.p variants={fadeUp} className="text-body text-muted-foreground max-w-lg mb-8">
            صفحة تقديم باسم شركتك، حاسبة دخل تقنع المندوب، ولوحة متابعة تُظهر كل متقدم في مرحلته. بدون واتساب
            مبعثر أو ملفات إكسيل.
          </motion.p>
          <motion.div variants={fadeUp} className="flex flex-wrap items-center gap-3">
            <Button asChild size="lg">
              <Link href="/dashboard">
                جرّب لوحة الشركة <ArrowLeft size={18} />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href={`/v/${demoSlug}`}>شاهد صفحة التقديم</Link>
            </Button>
          </motion.div>

          <motion.dl variants={fadeUp} className="mt-12 grid grid-cols-3 gap-6 max-w-md">
            <Stat value={stats.vendors} label="شركة على المنصة" />
            <Stat value={stats.applicants} label="متقدم في البايبلاين" />
            <Stat value={stats.activated} label="مندوب مفعّل" />
          </motion.dl>
        </motion.div>

        <PipelinePreview columns={preview} companyName={companyName} activated={stats.activated} />
      </div>
    </section>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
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

/** Compact preview of the demo company's real pipeline (names and counts come from the repository). */
function PipelinePreview({
  columns,
  companyName,
  activated,
}: {
  columns: PreviewColumn[];
  companyName: string;
  activated: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: EASE_OUT, delay: 0.2 }}
      className="relative"
    >
      <div className="absolute -inset-6 rounded-lg bg-brand/10 blur-2xl" aria-hidden />
      <div className="relative rounded-lg border bg-card shadow-lg p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3 mb-4 px-1">
          <div className="flex items-center gap-2">
            <span className="size-8 rounded-sm bg-navy text-white flex items-center justify-center">
              <KanbanSquare size={16} />
            </span>
            <p className="text-small font-bold">لوحة المتقدمين</p>
          </div>
          <span className="text-caption font-normal text-muted-foreground truncate">{companyName}</span>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {columns.map((col, ci) => (
            <div key={col.status} className="rounded-md bg-muted p-2 min-w-0">
              <div className="flex items-center justify-between gap-1 mb-2 px-1">
                <span className="inline-flex items-center gap-1 text-caption truncate">
                  <StatusDot status={col.status} className="size-1.5" /> {STATUS_META[col.status].label}
                </span>
                <span className="text-caption font-normal text-muted-foreground tabular-nums">{col.total}</span>
              </div>
              <div className="space-y-2">
                {col.names.length === 0 && (
                  <div className="rounded-sm border border-dashed border-border-strong py-4 text-center text-caption font-normal text-muted-foreground">
                    فارغ
                  </div>
                )}
                {col.names.map((name, i) => (
                  <motion.div
                    key={`${name}-${i}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.5 + ci * 0.12 + i * 0.08, duration: DURATION.slow, ease: EASE_OUT }}
                    className="rounded-sm bg-card border p-2 shadow-xs"
                  >
                    <p className="text-caption truncate">{name}</p>
                    <div className="mt-2 flex gap-1">
                      <span className="h-1.5 w-10 rounded-full bg-slate-200" />
                      <span className="h-1.5 w-6 rounded-full bg-slate-200" />
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <motion.div
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 1.2, duration: DURATION.slow, ease: EASE_OUT }}
          className="absolute -bottom-6 -start-4 sm:-start-8 rounded-md border bg-card shadow-md px-4 py-3 flex items-center gap-3"
        >
          <span className="size-8 rounded-sm bg-success-soft text-success-strong flex items-center justify-center">
            <BadgeCheck size={16} />
          </span>
          <div>
            <p className="text-caption font-normal text-muted-foreground">مناديب مفعّلون على المنصة</p>
            <p className="text-small font-bold">
              <AnimatedNumber value={activated} delay={1.3} /> مندوب
            </p>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}

// ============================================================
// Modules
// ============================================================
const modules = (slug: string) => [
  {
    href: '/dashboard',
    icon: <LayoutDashboard size={20} />,
    title: 'لوحة الشركة',
    desc: 'نظرة عامة على التوظيف، مؤشرات حية، وآخر المتقدمين.',
    tone: 'bg-brand-soft text-brand-strong',
  },
  {
    href: '/dashboard/pipeline',
    icon: <KanbanSquare size={20} />,
    title: 'بايبلاين المتقدمين',
    desc: 'لوحة Kanban بالسحب والإفلات، فلاتر، وملف لكل متقدم.',
    tone: 'bg-info-soft text-info-strong',
  },
  {
    href: `/v/${slug}`,
    icon: <Users size={20} />,
    title: 'صفحة التقديم العامة',
    desc: 'صفحة باسم الشركة ولونها، حاسبة دخل، ونموذج يقرأ الرقم القومي ويرفع صور البطاقة.',
    tone: 'bg-success-soft text-success-strong',
  },
  {
    href: `/v/${slug}/track`,
    icon: <ClipboardList size={20} />,
    title: 'بوابة تتبع المندوب',
    desc: 'المندوب يتابع مرحلته، مشرفه، ومستنداته من موبايله.',
    tone: 'bg-teal-soft text-teal-strong',
  },
  {
    href: `/v/${slug}/portal/login`,
    icon: <Smartphone size={20} />,
    title: 'بورتال المندوب',
    desc: 'المندوب المفعّل يرى تقفيلاته الأسبوعية ويشترك في الخدمات. للتجربة: amz1014 / demo1234',
    tone: 'bg-warning-soft text-warning-strong',
  },
  {
    href: '/admin',
    icon: <ShieldCheck size={20} />,
    title: 'إدارة المنصة',
    desc: 'كل الشركات، حالات الاشتراك، وسجل المدفوعات في مكان واحد.',
    tone: 'bg-navy text-white',
  },
];

export function HomeModules({ demoSlug }: { demoSlug: string }) {
  return (
    <section id="modules" className="container py-20 lg:py-24">
      <Reveal className="text-center mb-12">
        <p className="text-caption text-brand-strong mb-2">الموديولات</p>
        <h2 className="text-h2 lg:text-h1">ست واجهات، رحلة توظيف واحدة</h2>
      </Reveal>
      <motion.div
        variants={staggerContainer(0.07)}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, margin: '-10%' }}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
      >
        {modules(demoSlug).map((m) => (
          <motion.div key={m.href} variants={fadeUp}>
            <Link
              href={m.href}
              className="group block h-full rounded-md border bg-card p-6 shadow-sm hover:shadow-md hover:-translate-y-1 transition-[box-shadow,transform] duration-200 ease-out"
            >
              <div className={cn('size-12 rounded-sm flex items-center justify-center mb-4', m.tone)}>{m.icon}</div>
              <h3 className="text-h3 mb-2 flex items-center justify-between gap-2">
                {m.title}
                <ArrowLeft
                  size={16}
                  className="text-muted-foreground opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-[opacity,transform] duration-150"
                />
              </h3>
              <p className="text-small text-muted-foreground">{m.desc}</p>
            </Link>
          </motion.div>
        ))}
      </motion.div>
    </section>
  );
}

// ============================================================
// Flow
// ============================================================
const flow = [
  { n: '01', title: 'المندوب يقدّم', desc: 'من صفحة الشركة، في أقل من 3 دقائق، ويحصل على كود متابعة.' },
  { n: '02', title: 'الفريق يراجع', desc: 'الطلب يظهر فورًا في عمود «جديد» ويتم تعيين مشرف له.' },
  { n: '03', title: 'المستندات والتدريب', desc: 'المشرف يستلم المستندات ويحدد موعد التدريب والمقابلة.' },
  { n: '04', title: 'التفعيل', desc: 'المندوب يرى حالته تتحول إلى «مفعّل» ويبدأ أول شيفت.' },
];

export function HomeFlow() {
  return (
    <section id="flow" className="bg-navy text-white py-20 lg:py-24 overflow-hidden relative">
      <div className="absolute -top-24 -end-24 size-72 rounded-full bg-brand/20 blur-3xl" aria-hidden />
      <div className="container relative">
        <Reveal className="text-center mb-12">
          <p className="text-caption text-brand mb-2">كيف يعمل</p>
          <h2 className="text-h2 lg:text-h1">من الطلب إلى أول شيفت في 4 خطوات</h2>
        </Reveal>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
          {flow.map((s, i) => (
            <Reveal key={s.n} delay={i * 0.08}>
              <div className="rounded-md border border-white/10 bg-white/5 p-6 h-full">
                <p className="text-h2 text-brand tabular-nums mb-3">{s.n}</p>
                <h3 className="text-h3 mb-2">{s.title}</h3>
                <p className="text-small text-slate-300">{s.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

// ============================================================
// Footer
// ============================================================
export function HomeFooter() {
  return (
    <footer className="bg-card border-t">
      <div className="container py-10 flex flex-col lg:flex-row items-center justify-between gap-6 text-small text-muted-foreground">
        <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-start">
          <Wordmark size="sm" />
          <span>نسخة عرض تعمل على بيانات تجريبية في الذاكرة.</span>
        </div>
        <span dir="ltr" className="tabular-nums">
          © {new Date().getFullYear()} {BRAND_NAME}
        </span>
      </div>
    </footer>
  );
}
