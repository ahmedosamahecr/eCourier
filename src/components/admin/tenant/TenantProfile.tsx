'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, ExternalLink, ImageUp, Pencil, Trash2, TriangleAlert } from 'lucide-react';
import type { Vendor } from '@/types';
import { cn, formatDate, vendorThemeStyle } from '@/lib/utils';
import { THEME_PRESETS } from '@/lib/constants';
import { adminErrorMessage, adminFetch } from '@/lib/platform/client';
import { REASON_MIN } from '@/lib/platform/rules';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Input';
import { Alert } from '@/components/ui/Alert';
import { Sheet } from '@/components/ui/Sheet';
import { SubscriptionBadge } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toast';
import { ReasonDialog } from '../ReasonDialog';
import { TenantStatusActions } from '../TenantStatusActions';
import { TenantLogo } from '../kit';

interface Props {
  vendor: Vendor;
  effectiveStatus: Vendor['subscription_status'];
  stale: boolean;
  planLabel: string | null;
  canManage: boolean;
  canImpersonate: boolean;
  now: number;
}

/** Profile header (screens.md §3b): identity, contact, status, and the tenant-level actions. */
export function TenantProfile({ vendor, effectiveStatus, stale, planLabel, canManage, canImpersonate, now }: Props) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function startSupport(reason: string) {
    setBusy(true);
    const result = await adminFetch<{ redirect: string }>(`/api/admin/tenants/${vendor.id}/impersonate`, { method: 'POST', body: { reason } });
    setBusy(false);
    if (!result.ok) {
      setSupportOpen(false);
      if (result.error) toast.error(result.error);
      return;
    }
    window.location.assign(result.data.redirect);
  }

  const facts: [string, React.ReactNode][] = [
    ['المالك', vendor.owner_name],
    ['البريد', <bdi key="e" dir="ltr">{vendor.email}</bdi>],
    ['الموبايل', <bdi key="p" dir="ltr" className="tabular-nums">{vendor.phone}</bdi>],
    ['الرابط', <a key="s" href={`/v/${vendor.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary-strong hover:underline"><bdi dir="ltr">/v/{vendor.slug}</bdi> <ExternalLink size={12} /></a>],
    ['تاريخ التسجيل', formatDate(vendor.created_at)],
    ['لون الصفحة', <span key="c" className="inline-flex items-center gap-2"><span className="size-4 rounded-xs border" style={{ background: vendor.theme_color }} /><bdi dir="ltr">{vendor.theme_color}</bdi></span>],
  ];

  return (
    <Card id="profile" className="p-6 scroll-mt-24">
      <div className="flex flex-col lg:flex-row lg:items-start gap-5">
        <TenantLogo name={vendor.company_name} logoUrl={vendor.logo_url} color={vendor.theme_color} size="lg" />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-h2 font-bold">{vendor.company_name}</h1>
            <SubscriptionBadge status={effectiveStatus} />
            {stale && <span className="text-caption text-warning-strong">لم تُحدَّث الحالة بعد انتهاء الفترة</span>}
            {planLabel && <span className="inline-flex h-6 items-center rounded-full bg-muted px-2 text-caption">{planLabel}</span>}
          </div>
          <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-6 gap-y-2 text-small">
            {facts.map(([label, value]) => (
              <div key={label} className="flex items-center gap-2 min-w-0">
                <dt className="text-muted-foreground shrink-0">{label}:</dt>
                <dd className="truncate">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:justify-end lg:max-w-sm">
          {canManage && <TenantStatusActions vendor={vendor} now={now} />}
          {canImpersonate && (
            <Button size="sm" variant="secondary" onClick={() => setSupportOpen(true)}>
              <Eye size={14} /> عرض كالشركة
            </Button>
          )}
          {canManage && (
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              <Pencil size={14} /> تعديل الملف
            </Button>
          )}
        </div>
      </div>

      <ReasonDialog
        open={supportOpen}
        onClose={() => setSupportOpen(false)}
        onConfirm={startSupport}
        loading={busy}
        title={`فتح لوحة «${vendor.company_name}» كجلسة دعم؟`}
        description="تفتح لوحة الشركة كما يراها فريقها، للعرض فقط لمدة 30 دقيقة، مع شريط ظاهر طوال الجلسة. الأرقام القومية مخفية وصور الهوية لا تظهر. تُسجَّل الجلسة وسببها."
        confirmLabel="فتح جلسة الدعم"
        placeholder="مثال: تذكرة دعم رقم 1234 عن مرتبات الأسبوع"
      />
      {editing && <ProfileEditor vendor={vendor} onClose={() => setEditing(false)} />}
    </Card>
  );
}

function ProfileEditor({ vendor, onClose }: { vendor: Vendor; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({ company_name: vendor.company_name, owner_name: vendor.owner_name, email: vendor.email, phone: vendor.phone, slug: vendor.slug, theme_color: vendor.theme_color });
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const slugChanged = form.slug.trim().toLowerCase() !== vendor.slug;
  const validColor = /^#[0-9a-fA-F]{6}$/.test(form.theme_color);

  async function save() {
    const changed = Object.fromEntries(Object.entries(form).filter(([key, value]) => value.trim() !== String(vendor[key as keyof Vendor] ?? '')));
    if (Object.keys(changed).length === 0) return onClose();
    if (reason.trim().length < REASON_MIN) return setErrors({ reason: 'اكتب سبب التعديل (5 أحرف على الأقل)' });
    setSaving(true);
    const result = await adminFetch<{ vendor: Vendor }>(`/api/admin/tenants/${vendor.id}/profile`, { method: 'PATCH', body: { ...changed, reason } });
    setSaving(false);
    if (!result.ok) {
      if (result.error) setErrors(result.field ? { [result.field]: result.error } : { form: result.error });
      return;
    }
    toast.success('تم حفظ ملف الشركة');
    onClose();
    router.refresh();
  }

  async function uploadLogo(file: File) {
    setLogoBusy(true);
    const body = new FormData();
    body.append('file', file, file.name);
    if (reason.trim()) body.append('reason', reason.trim());
    try {
      const res = await fetch(`/api/admin/tenants/${vendor.id}/logo`, { method: 'POST', body });
      if (!res.ok) {
        const message = await adminErrorMessage(res, 'تعذر رفع الشعار');
        if (message) toast.error(message);
        return;
      }
      toast.success('تم رفع الشعار');
      router.refresh();
    } finally {
      setLogoBusy(false);
    }
  }

  async function removeLogo() {
    setLogoBusy(true);
    const result = await adminFetch(`/api/admin/tenants/${vendor.id}/logo`, { method: 'DELETE' });
    setLogoBusy(false);
    if (!result.ok) return result.error && toast.error(result.error);
    toast.success('تمت إزالة الشعار');
    router.refresh();
  }

  const field = (key: keyof typeof form, label: string, extra: { dir?: 'ltr'; hint?: string } = {}) => (
    <Field label={label} hint={extra.hint} error={errors[key]}>
      {(a11y) => <Input {...a11y} dir={extra.dir} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />}
    </Field>
  );

  return (
    <Sheet
      open
      onClose={onClose}
      title={`تعديل ملف ${vendor.company_name}`}
      description="تعديل من المنصة نيابة عن الشركة (تجاوز طارئ). يُسجَّل كل تغيير مع سببه."
      footer={
        <div className="flex gap-2 justify-end">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            إلغاء
          </Button>
          <Button onClick={save} loading={saving}>
            حفظ التعديل
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <section>
          <p className="text-small font-semibold mb-2">الشعار</p>
          <div className="flex items-center gap-3">
            <TenantLogo name={vendor.company_name} logoUrl={vendor.logo_url} color={vendor.theme_color} size="lg" />
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && uploadLogo(e.target.files[0])} />
            <Button size="sm" variant="outline" loading={logoBusy} onClick={() => fileRef.current?.click()}>
              <ImageUp size={14} /> {vendor.logo_url ? 'تغيير الشعار' : 'رفع شعار'}
            </Button>
            {vendor.logo_url && (
              <Button size="sm" variant="ghost" disabled={logoBusy} onClick={removeLogo}>
                <Trash2 size={14} /> إزالة
              </Button>
            )}
          </div>
          <p className="mt-1 text-caption text-muted-foreground">PNG أو JPEG أو WebP حتى 2 ميجابايت. يظهر على صفحة التقديم فورًا.</p>
        </section>
        {field('company_name', 'اسم الشركة')}
        {field('owner_name', 'اسم المالك')}
        {field('email', 'بريد الشركة', { dir: 'ltr' })}
        {field('phone', 'موبايل الشركة', { dir: 'ltr' })}
        {field('slug', 'رابط الصفحة', { dir: 'ltr', hint: 'حروف لاتينية صغيرة وأرقام وشرطات' })}
        {slugChanged && (
          <Alert tone="warning" compact icon={<TriangleAlert size={16} />}>
            الروابط القديمة ستتوقف: صفحة التقديم، وبوابة المتابعة، وبورتال المندوب المثبّت على موبايلات المناديب.
          </Alert>
        )}
        <section>
          <p className="text-small font-semibold mb-2">لون الصفحة</p>
          <div className="flex flex-wrap items-center gap-2">
            {THEME_PRESETS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={color}
                onClick={() => setForm({ ...form, theme_color: color })}
                className={cn('size-8 rounded-sm border-2', form.theme_color.toUpperCase() === color.toUpperCase() ? 'border-foreground' : 'border-transparent')}
                style={{ background: color }}
              />
            ))}
            <Input aria-label="لون مخصص" dir="ltr" value={form.theme_color} onChange={(e) => setForm({ ...form, theme_color: e.target.value })} className="w-32 h-9" />
          </div>
          {errors.theme_color && <p className="mt-1 text-caption text-danger-strong">{errors.theme_color}</p>}
          {validColor && (
            <div className="mt-3 rounded-md border p-3" style={vendorThemeStyle(form.theme_color)}>
              <span className="inline-flex h-9 items-center rounded-sm bg-primary px-4 text-small font-semibold text-primary-foreground">قدّم طلبك الآن</span>
            </div>
          )}
        </section>
        <Field label="سبب التعديل" required error={errors.reason} hint="يُحفظ في سجل الشركة مع اسمك.">
          {(a11y) => <Textarea {...a11y} value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-[72px]" />}
        </Field>
        {errors.form && (
          <Alert tone="danger" compact role="alert">
            {errors.form}
          </Alert>
        )}
      </div>
    </Sheet>
  );
}
