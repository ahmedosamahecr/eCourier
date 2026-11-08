'use client';

import { useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Input';
import { Alert } from '@/components/ui/Alert';

const EMPTY = { name: '', company: '', phone: '', email: '', fleet_size: '', message: '', website: '' };

/** The request-a-demo form; posts to POST /api/site/leads. Disabled in the operator preview. */
export function ContactForm({ title, buttonLabel, successMessage, page, preview }: { title: string; buttonLabel: string; successMessage: string; page: string; preview: boolean }) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (preview) return setErrors({ form: 'النموذج لا يُرسل من المعاينة.' });
    setBusy(true);
    setErrors({});
    try {
      const res = await fetch('/api/site/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, page }) });
      const body = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
      if (!res.ok) {
        setErrors(body.field ? { [body.field]: body.error ?? 'راجع هذا الحقل' } : { form: body.error ?? 'تعذر الإرسال. حاول مرة أخرى.' });
        return;
      }
      setSent(true);
      setForm(EMPTY);
    } catch {
      setErrors({ form: 'تعذر الاتصال. تحقق من الإنترنت وحاول مرة أخرى.' });
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div role="status" className="rounded-lg border bg-card p-8 text-center shadow-sm">
        <div className="mx-auto size-12 rounded-full bg-success-soft text-success-strong flex items-center justify-center">
          <CircleCheck size={24} aria-hidden />
        </div>
        <p className="mt-4 text-body font-semibold">{successMessage || 'وصلنا طلبك.'}</p>
      </div>
    );
  }

  const input = (key: keyof typeof EMPTY, label: string, options: { required?: boolean; dir?: 'ltr'; type?: string; placeholder?: string; autoComplete?: string } = {}) => (
    <Field label={label} required={options.required} error={errors[key]}>
      {(a11y) => (
        <Input
          {...a11y}
          type={options.type ?? 'text'}
          dir={options.dir}
          autoComplete={options.autoComplete}
          placeholder={options.placeholder}
          value={form[key]}
          onChange={(e) => {
            setForm({ ...form, [key]: e.target.value });
            if (errors[key]) setErrors((current) => ({ ...current, [key]: '' }));
          }}
        />
      )}
    </Field>
  );

  return (
    <form onSubmit={submit} noValidate className="relative rounded-lg border bg-card p-6 sm:p-8 shadow-sm space-y-4">
      {title && <h3 className="text-h3 mb-2">{title}</h3>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {input('name', 'الاسم', { required: true, autoComplete: 'name' })}
        {input('company', 'اسم الشركة', { required: true, autoComplete: 'organization' })}
        {input('phone', 'الموبايل', { required: true, dir: 'ltr', type: 'tel', placeholder: '01XXXXXXXXX', autoComplete: 'tel' })}
        {input('email', 'البريد (اختياري)', { dir: 'ltr', type: 'email', autoComplete: 'email' })}
      </div>
      {input('fleet_size', 'عدد المناديب تقريبًا (اختياري)', { placeholder: 'مثال: 50' })}
      <Field label="رسالتك (اختياري)" error={errors.message}>
        {(a11y) => <Textarea {...a11y} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="min-h-[96px]" />}
      </Field>
      {/* Honeypot: hidden from people and screen readers; bots tend to fill it. */}
      <div aria-hidden className="sr-only">
        <label>
          الموقع
          <input tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
        </label>
      </div>
      {errors.form && (
        <Alert tone="danger" compact role="alert">
          {errors.form}
        </Alert>
      )}
      <Button type="submit" size="lg" loading={busy} className="w-full sm:w-auto">
        {buttonLabel || 'أرسل'}
      </Button>
    </form>
  );
}
