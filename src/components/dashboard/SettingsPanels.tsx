'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Calculator, Check, ExternalLink, HeartPulse, ImagePlus, MapPin, Palette, Plus, Store, Trash2, Users } from 'lucide-react';
import type { Branch, CalculatorSettings, OptionalService, Project, ServiceZone, TeamSupervisor, Vendor } from '@/types';
import type { StaffClientInfo } from '@/lib/staff/session';
import { staffErrorMessage } from '@/lib/staff/client';
import { cn, contrastText, formatCurrency, vendorThemeProps } from '@/lib/utils';
import { calculateWeeklyEarnings } from '@/lib/calculator';
import { THEME_PRESETS } from '@/lib/constants';
import { DURATION, EASE_OUT, springSnappy } from '@/lib/motion';
import { Card, SectionHeading } from '@/components/ui/Card';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Field, FieldError, Input } from '@/components/ui/Input';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Avatar, EmptyState, PageHeader, SegmentedControl } from '@/components/ui/Primitives';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { ProjectsManager } from './ProjectsManager';
import { ServicesManager } from './ServicesManager';
import { TeamManager } from './TeamManager';
import { LandingContentEditor } from './LandingContentEditor';

export type SettingsTab = 'calculator' | 'appearance' | 'content' | 'zones' | 'team' | 'projects' | 'services';

const jsonHeaders = { 'Content-Type': 'application/json' };

export function SettingsView({
  vendor,
  staff,
  zones,
  supervisors,
  projects,
  branches,
  services,
  serviceSubscribers,
  courierCounts,
  allowedTabs,
  initialTab,
  customBranding,
}: {
  vendor: Vendor;
  staff: StaffClientInfo;
  zones: ServiceZone[];
  supervisors: TeamSupervisor[];
  projects: Project[];
  branches: Branch[];
  services: OptionalService[];
  serviceSubscribers: Record<string, number>;
  courierCounts: Record<string, number>;
  /** Tabs the member's role covers (decided on the server); the others are not rendered. */
  allowedTabs: SettingsTab[];
  initialTab: SettingsTab;
  customBranding: boolean;
}) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const allowed = new Set(allowedTabs);

  return (
    <div className="p-5 lg:p-8 max-w-screen-lg mx-auto">
      <PageHeader
        title="الإعدادات"
        description="كل ما يظهر للمندوب يُدار من هنا: حاسبة الدخل واللون في صفحة التقديم، والمناطق والمشرفون، ومشاريع العملاء وشروط محاسبتهم، والخدمات الاختيارية."
        actions={
          <Button variant="outline" asChild>
            <a href={`/v/${vendor.slug}`} target="_blank" rel="noreferrer">
              معاينة الصفحة <ExternalLink size={16} />
            </a>
          </Button>
        }
      />

      <SegmentedControl<SettingsTab>
        ariaLabel="أقسام الإعدادات"
        value={tab}
        onChange={setTab}
        className="mb-6 w-full sm:w-auto overflow-x-auto"
        options={(
          [
            { value: 'calculator', label: <span className="inline-flex items-center gap-2"><Calculator size={14} /> حاسبة الدخل</span> },
            { value: 'appearance', label: <span className="inline-flex items-center gap-2"><Palette size={14} /> المظهر</span> },
            { value: 'content', label: <span className="inline-flex items-center gap-2"><Store size={14} /> محتوى الصفحة</span> },
            { value: 'zones', label: <span className="inline-flex items-center gap-2"><MapPin size={14} /> المناطق</span>, count: zones.length },
            { value: 'team', label: <span className="inline-flex items-center gap-2"><Users size={14} /> الفريق</span>, count: supervisors.length },
            { value: 'projects', label: <span className="inline-flex items-center gap-2"><Store size={14} /> المشاريع</span>, count: projects.filter((p) => p.is_active).length },
            { value: 'services', label: <span className="inline-flex items-center gap-2"><HeartPulse size={14} /> الخدمات</span>, count: services.filter((s) => s.is_active).length },
          ] as { value: SettingsTab; label: React.ReactNode; count?: number }[]
        ).filter((option) => allowed.has(option.value))}
      />

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: DURATION.base, ease: EASE_OUT }}
        >
          {tab === 'calculator' && allowed.has('calculator') && <CalculatorSettingsPanel vendor={vendor} />}
          {tab === 'appearance' && allowed.has('appearance') && <ThemeColorPanel vendor={vendor} customBranding={customBranding} />}
          {tab === 'content' && allowed.has('content') && <LandingContentEditor vendor={vendor} />}
          {tab === 'zones' && allowed.has('zones') && <ZonesManager vendorId={vendor.id} initialZones={zones} />}
          {tab === 'team' && allowed.has('team') && <TeamManager staff={staff} initialSupervisors={supervisors} />}
          {tab === 'projects' && allowed.has('projects') && (
            <ProjectsManager vendorId={vendor.id} initialProjects={projects} initialBranches={branches} zones={zones} courierCounts={courierCounts} />
          )}
          {tab === 'services' && allowed.has('services') && <ServicesManager vendorId={vendor.id} initialServices={services} subscribers={serviceSubscribers} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ============================================================
// Calculator settings
// ============================================================
export function CalculatorSettingsPanel({ vendor }: { vendor: Vendor }) {
  const toast = useToast();
  const [saved, setSaved] = useState<CalculatorSettings>(vendor.calculator_settings);
  const [settings, setSettings] = useState<CalculatorSettings>(vendor.calculator_settings);
  const [saving, setSaving] = useState(false);

  const dirty = JSON.stringify(settings) !== JSON.stringify(saved);
  const preview = useMemo(() => calculateWeeklyEarnings(2, 6, settings), [settings]);
  // Whole pounds only, like the server's whitelist (src/app/api/vendors/[id]/route.ts).
  const invalid = Object.values(settings).some((v) => !Number.isInteger(v) || v < 0);

  async function save() {
    setSaving(true);
    try {
      const res = await fetch(`/api/vendors/${vendor.id}`, {
        method: 'PATCH',
        headers: jsonHeaders,
        body: JSON.stringify({ calculator_settings: settings }),
      });
      if (!res.ok) {
        const problem = await staffErrorMessage(res, 'حاول مرة أخرى.');
        if (problem) toast.error('تعذر الحفظ', problem);
        return;
      }
      setSaved(settings);
      toast.success('تم حفظ إعدادات الحاسبة', 'الأرقام الجديدة ظاهرة الآن في صفحة التقديم.');
    } catch {
      toast.error('تعذر الحفظ', 'حاول مرة أخرى.');
    } finally {
      setSaving(false);
    }
  }

  const fields: { key: keyof CalculatorSettings; label: string; hint: string; unit: string }[] = [
    { key: 'base_shift_rate', label: 'سعر الشيفت الأساسي', hint: 'ما يحصل عليه المندوب لكل شيفت بغض النظر عن الطلبات', unit: 'ج.م' },
    { key: 'avg_orders_per_shift', label: 'متوسط الطلبات في الشيفت', hint: 'رقم واقعي من بياناتك، يُستخدم لتقدير العمولة', unit: 'طلب' },
    { key: 'per_order_bonus', label: 'عمولة الطلب الواحد', hint: 'تُضاف فوق سعر الشيفت لكل طلب', unit: 'ج.م' },
    { key: 'peak_hour_bonus', label: 'بونص الذروة اليومي', hint: 'يُحسب مرة واحدة لكل يوم عمل', unit: 'ج.م' },
  ];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-5 items-start">
      <Card className="p-6">
        <SectionHeading title="أرقام حاسبة الدخل" description="هذه القيم تحدد ما يراه المندوب عند تحريك الحاسبة." />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {fields.map((f) => (
            <Field key={f.key} label={f.label} hint={f.hint}>
              {(a11y) => (
                <div className="relative">
                  <Input
                    {...a11y}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={settings[f.key]}
                    onChange={(e) => setSettings((s) => ({ ...s, [f.key]: Number(e.target.value) }))}
                    className="pe-14 tabular-nums"
                  />
                  <span className="absolute end-4 top-1/2 -translate-y-1/2 text-caption font-normal text-muted-foreground pointer-events-none">
                    {f.unit}
                  </span>
                </div>
              )}
            </Field>
          ))}
        </div>
        <div className="mt-6 flex items-center justify-between gap-3 flex-wrap">
          <p className="text-caption font-normal text-muted-foreground">
            {dirty ? 'لديك تغييرات غير محفوظة.' : 'كل التغييرات محفوظة.'}
          </p>
          <div className="flex gap-2">
            {dirty && (
              <Button variant="ghost" onClick={() => setSettings(saved)} disabled={saving}>
                تراجع
              </Button>
            )}
            <Button onClick={save} loading={saving} disabled={!dirty || invalid}>
              <Check size={16} /> حفظ الإعدادات
            </Button>
          </div>
        </div>
      </Card>

      <Card className="p-6 bg-navy text-on-navy border-transparent">
        <p className="text-caption text-on-navy-muted mb-1">معاينة حية — شيفتان يوميًا × 6 أيام</p>
        <p className="text-h1 font-extrabold tracking-tight tabular-nums">
          <AnimatedNumber value={preview.totalWeekly} format={formatCurrency} duration={0.6} />
        </p>
        <p className="text-caption font-normal text-on-navy-muted mt-1">دخل أسبوعي تقديري</p>
        <dl className="mt-6 space-y-3 text-small">
          <PreviewRow label="الأساسي" value={preview.baseSalary} total={preview.totalWeekly} bar="bg-on-navy-muted" />
          <PreviewRow label="عمولة الطلبات" value={preview.orderBonus} total={preview.totalWeekly} bar="bg-primary" />
          <PreviewRow label="بونص الذروة" value={preview.peakBonus} total={preview.totalWeekly} bar="bg-teal-bright" />
        </dl>
      </Card>
    </div>
  );
}

function PreviewRow({ label, value, total, bar }: { label: string; value: number; total: number; bar: string }) {
  const pct = total > 0 ? (value / total) * 100 : 0;
  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-2">
        <dt className="text-on-navy-muted">{label}</dt>
        <dd className="font-bold tabular-nums">{formatCurrency(value)}</dd>
      </div>
      <div className="h-1.5 rounded-full bg-on-navy/10 overflow-hidden">
        <motion.div
          className={cn('h-full rounded-full', bar)}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: EASE_OUT }}
        />
      </div>
    </div>
  );
}

// ============================================================
// Theme color
// ============================================================
export function ThemeColorPanel({ vendor, customBranding }: { vendor: Vendor; customBranding: boolean }) {
  const toast = useToast();
  const router = useRouter();
  const logoInput = useRef<HTMLInputElement>(null);
  const [savedName, setSavedName] = useState(vendor.company_name);
  const [name, setName] = useState(vendor.company_name);
  const [saved, setSaved] = useState(vendor.theme_color);
  const [color, setColor] = useState(vendor.theme_color);
  const [logoUrl, setLogoUrl] = useState(vendor.logo_url ?? null);
  const [saving, setSaving] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const validHex = /^#[0-9a-fA-F]{6}$/.test(color);
  const cleanName = name.trim().replace(/\s+/g, ' ');
  const validName = cleanName.length >= 3 && cleanName.length <= 60;
  const dirty = color.toLowerCase() !== saved.toLowerCase() || cleanName !== savedName;

  async function save() {
    if (!validHex || !validName) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/vendors/${vendor.id}`, {
        method: 'PATCH',
        headers: jsonHeaders,
        body: JSON.stringify({ company_name: cleanName, theme_color: color }),
      });
      if (!res.ok) {
        const problem = await staffErrorMessage(res, 'حاول مرة أخرى.');
        if (problem) toast.error('تعذر حفظ الهوية', problem);
        return;
      }
      setSavedName(cleanName);
      setName(cleanName);
      setSaved(color);
      toast.success('تم تحديث هوية الشركة', 'الاسم واللون ظاهران الآن في صفحة التقديم.');
      router.refresh();
    } catch {
      toast.error('تعذر حفظ الهوية');
    } finally {
      setSaving(false);
    }
  }

  async function uploadLogo(file: File | undefined) {
    if (!file || !customBranding) return;
    setLogoBusy(true);
    try {
      const form = new FormData();
      form.set('file', file, file.name);
      const response = await fetch(`/api/vendors/${vendor.id}/logo`, { method: 'POST', body: form });
      if (!response.ok) {
        const problem = await staffErrorMessage(response, 'حاول مرة أخرى.');
        if (problem) toast.error('تعذر رفع الشعار', problem);
        return;
      }
      const payload = (await response.json()) as { vendor: Vendor };
      setLogoUrl(payload.vendor.logo_url ?? null);
      toast.success('تم تحديث شعار الشركة');
      router.refresh();
    } catch {
      toast.error('تعذر رفع الشعار');
    } finally {
      setLogoBusy(false);
      if (logoInput.current) logoInput.current.value = '';
    }
  }

  async function removeLogo() {
    if (!customBranding || !logoUrl) return;
    setLogoBusy(true);
    try {
      const response = await fetch(`/api/vendors/${vendor.id}/logo`, { method: 'DELETE' });
      if (!response.ok) {
        const problem = await staffErrorMessage(response, 'حاول مرة أخرى.');
        if (problem) toast.error('تعذر حذف الشعار', problem);
        return;
      }
      setLogoUrl(null);
      toast.success('تم حذف شعار الشركة');
      router.refresh();
    } catch {
      toast.error('تعذر حذف الشعار');
    } finally {
      setLogoBusy(false);
    }
  }

  const safe = validHex ? color : saved;
  const previewTheme = vendorThemeProps(safe);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-5 items-start">
      <Card className="p-6">
        <SectionHeading title="هوية الشركة" description="اسم الشركة وشعارها ولونها يظهرون في صفحة التقديم وبوابات المتقدم والمندوب." />
        <div className="space-y-5 mb-6">
          <Field label="اسم الشركة" required error={!validName ? 'اسم الشركة من 3 إلى 60 حرفًا' : undefined}>
            {(a11y) => <Input {...a11y} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />}
          </Field>

          <div>
            <p className="text-small font-semibold mb-2">شعار الشركة</p>
            {!customBranding ? (
              <Alert tone="warning" compact>رفع شعار مخصص غير متاح في باقتك الحالية.</Alert>
            ) : (
              <div className="flex items-center gap-3 rounded-md border bg-subtle p-3">
                <div className="size-16 shrink-0 overflow-hidden rounded-sm border bg-card flex items-center justify-center">
                  {logoUrl ? (
                    // The upload route validates the bytes and serves only safe raster images.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logoUrl} alt="شعار الشركة" className="size-full object-contain" />
                  ) : (
                    <Avatar name={cleanName || savedName} color={safe} size="md" className="rounded-sm" />
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <input ref={logoInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void uploadLogo(e.target.files?.[0])} />
                  <Button type="button" size="sm" variant="outline" loading={logoBusy} onClick={() => logoInput.current?.click()}>
                    <ImagePlus size={14} /> {logoUrl ? 'تغيير الشعار' : 'رفع شعار'}
                  </Button>
                  {logoUrl && (
                    <Button type="button" size="sm" variant="ghost" disabled={logoBusy} onClick={() => void removeLogo()} className="text-danger-strong">
                      <Trash2 size={14} /> حذف الشعار
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="border-t pt-5">
          <h3 className="text-body font-bold mb-1">لون الهوية</h3>
          <p className="text-caption text-muted-foreground mb-4">يُستخدم في الأزرار والشارات والتظليل في صفحة التقديم وبوابة التتبع.</p>
        </div>
        <div className="flex flex-wrap gap-3 mb-5">
          {THEME_PRESETS.map((c) => {
            const active = c.toLowerCase() === color.toLowerCase();
            return (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={`اللون ${c}`}
                aria-pressed={active}
                className="relative size-11 rounded-full border-2 border-control transition-transform duration-150 hover:scale-105 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-ring"
                style={{ backgroundColor: c }}
              >
                {active && (
                  <motion.span
                    layoutId="theme-active"
                    transition={springSnappy}
                    className="absolute -inset-1 rounded-full border-2 border-navy"
                  />
                )}
                {active && <Check size={16} className="absolute inset-0 m-auto" style={{ color: contrastText(c) }} />}
              </button>
            );
          })}
        </div>

        {/* U+2066…U+2069 isolate the Latin code so it keeps its "#" in front inside Arabic text. */}
        <Field label="لون مخصص" hint={'أدخل كود HEX مثل \u2066#FF7A1A\u2069'} error={!validHex ? 'كود اللون غير صحيح' : undefined}>
          {(a11y) => (
            <div className="flex gap-2">
              <input
                type="color"
                aria-label="اختيار لون"
                value={safe}
                onChange={(e) => setColor(e.target.value.toUpperCase())}
                className="h-11 w-14 shrink-0 rounded-sm border border-control bg-card p-1 cursor-pointer"
              />
              <Input
                {...a11y}
                value={color}
                onChange={(e) => setColor(e.target.value.trim())}
                dir="ltr"
                className="font-mono uppercase tabular-nums"
              />
            </div>
          )}
        </Field>

        <div className="mt-6 flex items-center justify-end gap-2">
          {dirty && (
            <Button variant="ghost" onClick={() => { setColor(saved); setName(savedName); }} disabled={saving}>
              تراجع
            </Button>
          )}
          <Button onClick={save} loading={saving} disabled={!dirty || !validHex || !validName}>
            <Check size={16} /> حفظ الهوية
          </Button>
        </div>
      </Card>

      {/* Live preview: the same theme scope the public pages use, fed with the unsaved color. */}
      <Card className="overflow-hidden">
        <div className="px-5 py-3 border-b bg-subtle text-caption text-muted-foreground">معاينة صفحة التقديم</div>
        <div
          {...previewTheme}
          className="p-6 transition-colors duration-200"
          style={{ ...previewTheme.style, background: 'linear-gradient(180deg, hsl(var(--primary) / 0.1), transparent)' }}
        >
          <div className="flex items-center justify-between gap-3 mb-6">
            <div className="flex items-center gap-2 min-w-0">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoUrl} alt="" className="size-10 rounded-sm object-contain" />
              ) : (
                <Avatar name={cleanName || savedName} color={safe} size="md" className="rounded-sm" />
              )}
              <span className="text-small font-bold truncate">{cleanName || savedName}</span>
            </div>
            <span className="inline-flex h-8 items-center rounded-sm px-3 text-caption bg-primary text-primary-foreground transition-colors duration-200">
              قدّم الآن
            </span>
          </div>
          <span className="inline-flex h-7 items-center rounded-full px-3 text-caption mb-3 bg-primary-soft text-primary-strong transition-colors duration-200">
            وظائف مناديب توصيل
          </span>
          <h3 className="text-h2 font-extrabold mb-2">
            اشتغل مع <span className="text-primary-strong transition-colors duration-200">{cleanName || savedName}</span>
          </h3>
          <p className="text-small text-muted-foreground mb-5">دخل أسبوعي واضح، مواعيد مرنة، ومشرف يتابعك من أول يوم.</p>
          <div className="flex gap-2">
            <span className="inline-flex h-9 items-center rounded-sm px-4 text-caption bg-primary text-primary-foreground">قدّم طلبك</span>
            <span className="inline-flex h-9 items-center rounded-sm border border-border-strong bg-card px-4 text-caption">احسب دخلك</span>
          </div>
        </div>
      </Card>
    </div>
  );
}

// ============================================================
// Zones
// ============================================================
export function ZonesManager({ vendorId, initialZones }: { vendorId: string; initialZones: ServiceZone[] }) {
  const toast = useToast();
  const [zones, setZones] = useState(initialZones);
  const [newZone, setNewZone] = useState('');
  const [adding, setAdding] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ServiceZone | null>(null);
  const [deleting, setDeleting] = useState(false);

  const duplicate = zones.some((z) => z.zone_name.trim() === newZone.trim());

  async function addZone(e: React.FormEvent) {
    e.preventDefault();
    const name = newZone.trim();
    if (!name || duplicate) return;
    setAdding(true);
    try {
      const res = await fetch('/api/zones', {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ vendorId, zoneName: name }),
      });
      if (!res.ok) throw new Error();
      const zone: ServiceZone = await res.json();
      setZones((prev) => [...prev, zone]);
      setNewZone('');
      toast.success(`تمت إضافة منطقة «${name}»`);
    } catch {
      toast.error('تعذر إضافة المنطقة');
    } finally {
      setAdding(false);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    const target = pendingDelete;
    try {
      const res = await fetch(`/api/zones/${target.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      setZones((prev) => prev.filter((z) => z.id !== target.id));
      toast.success(`تم حذف «${target.zone_name}»`);
    } catch {
      toast.error('تعذر حذف المنطقة');
    } finally {
      setDeleting(false);
      setPendingDelete(null);
    }
  }

  return (
    <Card className="p-6 max-w-2xl">
      <SectionHeading title="مناطق الخدمة" description="المندوب يختار منها منطقته المفضلة أثناء التقديم." />
      <form onSubmit={addZone} className="flex gap-2 mb-5">
        <Input
          value={newZone}
          onChange={(e) => setNewZone(e.target.value)}
          placeholder="اسم المنطقة، مثال: المعادي"
          aria-label="اسم المنطقة الجديدة"
          aria-invalid={duplicate || undefined}
        />
        <Button type="submit" loading={adding} disabled={!newZone.trim() || duplicate}>
          <Plus size={16} /> إضافة
        </Button>
      </form>
      {duplicate && <FieldError className="-mt-3 mb-4">هذه المنطقة موجودة بالفعل.</FieldError>}

      {zones.length === 0 ? (
        <EmptyState pattern="parcel" compact title="لا توجد مناطق" description="أضف أول منطقة ليتمكن المناديب من التقديم." />
      ) : (
        <ul className="flex flex-wrap gap-2">
          <AnimatePresence initial={false}>
            {zones.map((z) => (
              <motion.li
                key={z.id}
                layout
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={springSnappy}
                className="group inline-flex h-10 items-center gap-2 rounded-sm border bg-subtle ps-3 pe-1 text-small font-medium"
              >
                <MapPin size={14} className="text-muted-foreground" />
                {z.zone_name}
                <button
                  type="button"
                  onClick={() => setPendingDelete(z)}
                  aria-label={`حذف ${z.zone_name}`}
                  className="size-8 rounded-xs text-muted-foreground hover:bg-danger-soft hover:text-danger-strong flex items-center justify-center transition-colors duration-150"
                >
                  <Trash2 size={14} />
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title={`حذف منطقة «${pendingDelete?.zone_name ?? ''}»`}
        description="المتقدمون المرتبطون بهذه المنطقة سيظهرون «بدون منطقة»."
      />
    </Card>
  );
}
