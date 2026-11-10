'use client';

import { useState } from 'react';
import { HeartPulse, Pencil, Plus, Power, PowerOff, Users } from 'lucide-react';
import type { OptionalService } from '@/types';
import { cn } from '@/lib/utils';
import { formatPiasters, piastersToInput } from '@/lib/money';
import { Card, SectionHeading } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Chip } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/Primitives';
import { Alert } from '@/components/ui/Alert';
import { useToast } from '@/components/ui/Toast';
import { AmountInput } from '@/components/payroll/PayTermsEditor';

const jsonHeaders = { 'Content-Type': 'application/json' };

export function ServicesManager({
  vendorId,
  initialServices,
  subscribers,
}: {
  vendorId: string;
  initialServices: OptionalService[];
  /** Active subscribers per service id. */
  subscribers: Record<string, number>;
}) {
  const [services, setServices] = useState(initialServices);
  const [editing, setEditing] = useState<{ service: OptionalService | null } | null>(null);
  const toast = useToast();

  async function toggle(service: OptionalService) {
    const res = await fetch(`/api/services/${service.id}`, { method: 'PATCH', headers: jsonHeaders, body: JSON.stringify({ is_active: !service.is_active }) });
    if (!res.ok) return toast.error('تعذر تغيير حالة الخدمة');
    const updated: OptionalService = await res.json();
    setServices((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    toast.success(updated.is_active ? `تم تفعيل «${updated.name}»` : `تم إيقاف «${updated.name}»`, updated.is_active ? undefined : 'المشتركون الحاليون يستمر خصمهم حتى يلغوا الاشتراك.');
  }

  return (
    <Card className="p-6">
      <SectionHeading
        title="الخدمات الاختيارية"
        description="خدمات يشترك فيها المندوب من بورتاله وتُخصم قيمتها الأسبوعية من مرتبه، مثل التأمين الصحي وصندوق الطوارئ."
        action={
          <Button onClick={() => setEditing({ service: null })}>
            <Plus size={16} /> خدمة جديدة
          </Button>
        }
      />
      {services.length === 0 ? (
        <EmptyState pattern="parcel" icon={<HeartPulse size={20} />} title="لا توجد خدمات بعد" description="أضف خدمة بقيمة اشتراك أسبوعية ليراها المناديب في بورتالهم." />
      ) : (
        <ul className="space-y-2">
          {services.map((service) => (
            <li key={service.id} className={cn('flex items-start gap-3 rounded-md border bg-card p-4', !service.is_active && 'opacity-70')}>
              <span className="size-10 shrink-0 rounded-sm bg-teal-soft text-teal-strong flex items-center justify-center">
                <HeartPulse size={18} />
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-body font-bold">{service.name}</span>
                  <Chip tone="brand">{formatPiasters(service.weekly_fee_piasters)} / أسبوع</Chip>
                  <Chip>
                    <Users size={12} /> {subscribers[service.id] ?? 0} مشترك
                  </Chip>
                  {!service.is_active && <Chip tone="outline">موقوفة</Chip>}
                </div>
                {service.description && <p className="text-caption font-normal text-muted-foreground mt-1">{service.description}</p>}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Button variant="ghost" size="icon-sm" onClick={() => setEditing({ service })} aria-label={`تعديل ${service.name}`}>
                  <Pencil size={16} />
                </Button>
                <Button variant="ghost" size="icon-sm" onClick={() => toggle(service)} aria-label={service.is_active ? `إيقاف ${service.name}` : `تفعيل ${service.name}`}>
                  {service.is_active ? <PowerOff size={16} /> : <Power size={16} />}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.service ? `تعديل ${editing.service.name}` : 'خدمة جديدة'} description="الاسم والوصف الذي يراه المندوب، وقيمة الاشتراك الأسبوعي.">
        {editing && (
          <ServiceForm
            key={editing.service?.id ?? 'new'}
            vendorId={vendorId}
            service={editing.service}
            onClose={() => setEditing(null)}
            onSaved={(saved, created) => {
              setServices((prev) => (created ? [...prev, saved] : prev.map((s) => (s.id === saved.id ? saved : s))));
              setEditing(null);
            }}
          />
        )}
      </Modal>
    </Card>
  );
}

function ServiceForm({
  vendorId,
  service,
  onClose,
  onSaved,
}: {
  vendorId: string;
  service: OptionalService | null;
  onClose: () => void;
  onSaved: (service: OptionalService, created: boolean) => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(service?.name ?? '');
  const [description, setDescription] = useState(service?.description ?? '');
  const [fee, setFee] = useState(service ? piastersToInput(service.weekly_fee_piasters) : '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      const body = { vendorId, name, description, weekly_fee_piasters: fee };
      const res = service
        ? await fetch(`/api/services/${service.id}`, { method: 'PATCH', headers: jsonHeaders, body: JSON.stringify(body) })
        : await fetch('/api/services', { method: 'POST', headers: jsonHeaders, body: JSON.stringify(body) });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
        if (data.field) setErrors({ [data.field]: data.error ?? 'قيمة غير صالحة' });
        else toast.error(data.error ?? 'حدث خطأ');
        return;
      }
      const saved: OptionalService = await res.json();
      toast.success(service ? 'تم تحديث الخدمة' : `تمت إضافة «${saved.name}»`);
      onSaved(saved, !service);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <Field label="اسم الخدمة" required error={errors.name}>
        {(a11y) => <Input {...a11y} value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: تأمين صحي" />}
      </Field>
      <Field label="الوصف" hint="يظهر للمندوب تحت اسم الخدمة" error={errors.description}>
        {(a11y) => <Textarea {...a11y} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="ما الذي تغطيه الخدمة؟" />}
      </Field>
      <Field label="الاشتراك الأسبوعي" required error={errors.weekly_fee_piasters}>
        {(a11y) => <AmountInput {...a11y} value={fee} onChange={setFee} />}
      </Field>
      {service && <Alert tone="info" compact>القيمة الجديدة تُطبّق على التقفيلات التي تُحسب بعد الحفظ.</Alert>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose} disabled={saving}>
          إلغاء
        </Button>
        <Button onClick={save} loading={saving}>
          {service ? 'حفظ التعديلات' : 'إضافة الخدمة'}
        </Button>
      </div>
    </div>
  );
}
