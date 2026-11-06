'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  FileCheck2,
  KeyRound,
  PartyPopper,
  Pencil,
  Radar,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import type { DocumentTypeCode, ServiceZone, Vendor, VehicleType } from '@/types';
import { cn } from '@/lib/utils';
import { VEHICLE_META } from '@/lib/constants';
import { DURATION, EASE_OUT, springSnappy } from '@/lib/motion';
import { toWesternDigits } from '@/lib/egypt/digits';
import { ageOn, cairoToday, governorateName, previewNationalId } from '@/lib/egypt/national-id';
import {
  checkNationalId,
  formatAge,
  formatIsoDate,
  formatNationalId,
  fullNameError,
  passwordError,
  phoneError,
} from '@/lib/applicant-rules';
import {
  applicableDocuments,
  DATE_LABELS,
  documentDateError,
  documentRequirement,
  REQUIREMENT_LABELS,
} from '@/lib/documents';
import { postFormWithProgress, precheckFile, prepareImage } from '@/lib/uploads/client';
import { MAX_UPLOAD_BYTES, UPLOAD_ERROR_MESSAGES } from '@/lib/uploads/limits';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Field, FieldError, Input, Select } from '@/components/ui/Input';
import { FileDrop, type FileDropFile } from '@/components/ui/FileDrop';
import { Reveal } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/Toast';
import { NationalIdField } from './NationalIdField';

// Runs inside the vendor page's theme scope: `primary` is the vendor's color.

interface FormState {
  full_name: string;
  phone: string;
  national_id: string;
  vehicle_type: VehicleType | '';
  zone_id: string;
  password: string;
}

type FieldKey = keyof FormState;
type Errors = Partial<Record<FieldKey, string>>;
type DocMap<T> = Partial<Record<DocumentTypeCode, T>>;

interface DocDraft {
  file: File;
  preview: FileDropFile;
  date: string;
}

interface SubmitResponse {
  application_code?: string;
  error?: string;
  field?: string;
  code?: string;
}

const STEPS = [
  { title: 'بياناتك الأساسية', short: 'البيانات', desc: 'كما هي مكتوبة في البطاقة الشخصية' },
  { title: 'المركبة والمنطقة', short: 'العمل', desc: 'كيف وأين تفضّل العمل' },
  { title: 'المستندات', short: 'المستندات', desc: 'صوّر البطاقة الآن، والباقي يمكنك رفعه لاحقًا' },
  { title: 'المراجعة والتأكيد', short: 'التأكيد', desc: 'راجع بياناتك واختر كلمة مرور لمتابعة الطلب' },
];

const STEP_OF_FIELD: Record<FieldKey, number> = {
  full_name: 0,
  phone: 0,
  national_id: 0,
  vehicle_type: 1,
  zone_id: 1,
  password: 3,
};

const vehicleOrder: VehicleType[] = ['motorcycle', 'scooter', 'bicycle'];

export function ApplicationForm({ vendor, zones }: { vendor: Vendor; zones: ServiceZone[] }) {
  const toast = useToast();
  const today = useMemo(() => cairoToday(), []);

  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [errors, setErrors] = useState<Errors>({});
  const [form, setForm] = useState<FormState>({
    full_name: '',
    phone: '',
    national_id: '',
    vehicle_type: '',
    zone_id: '',
    password: '',
  });
  const [docs, setDocs] = useState<DocMap<DocDraft>>({});
  const [preparing, setPreparing] = useState<DocMap<boolean>>({});
  const [docErrors, setDocErrors] = useState<DocMap<string>>({});
  const [dateErrors, setDateErrors] = useState<DocMap<string>>({});
  const [submitProgress, setSubmitProgress] = useState<number | null>(null);
  const [duplicate, setDuplicate] = useState<string | null>(null);
  const [result, setResult] = useState<{ code: string; pendingDocs: string[] } | null>(null);

  // Local previews are blob: URLs; release them when the form goes away.
  const docsRef = useRef(docs);
  docsRef.current = docs;
  useEffect(
    () => () => {
      Object.values(docsRef.current).forEach((draft) => draft?.preview.previewUrl && URL.revokeObjectURL(draft.preview.previewUrl));
    },
    []
  );

  const vehicle = form.vehicle_type || 'motorcycle';
  const docTypes = applicableDocuments(vehicle);
  const submitting = submitProgress !== null;

  function update<K extends FieldKey>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
    if (duplicate && (key === 'national_id' || key === 'phone')) setDuplicate(null);
  }

  function chooseVehicle(next: VehicleType) {
    update('vehicle_type', next);
    // A bicycle needs no license: drop a license already picked for another vehicle.
    for (const code of Object.keys(docsRef.current) as DocumentTypeCode[]) {
      if (documentRequirement(code, next) === 'hidden') removeDoc(code);
    }
  }

  async function chooseDoc(code: DocumentTypeCode, picked: File) {
    setDocErrors((prev) => ({ ...prev, [code]: undefined }));
    const problem = precheckFile(picked);
    if (problem) {
      setDocErrors((prev) => ({ ...prev, [code]: UPLOAD_ERROR_MESSAGES[problem] }));
      return;
    }
    setPreparing((prev) => ({ ...prev, [code]: true }));
    const prepared = await prepareImage(picked);
    setPreparing((prev) => ({ ...prev, [code]: false }));
    if (prepared.size > MAX_UPLOAD_BYTES) {
      setDocErrors((prev) => ({ ...prev, [code]: UPLOAD_ERROR_MESSAGES.tooLarge }));
      return;
    }
    const old = docsRef.current[code];
    if (old?.preview.previewUrl) URL.revokeObjectURL(old.preview.previewUrl);
    const previewUrl = prepared.type.startsWith('image/') ? URL.createObjectURL(prepared) : null;
    setDocs((prev) => ({
      ...prev,
      [code]: {
        file: prepared,
        date: prev[code]?.date ?? '',
        preview: { name: picked.name, size: prepared.size, mimeType: prepared.type, previewUrl },
      },
    }));
  }

  function removeDoc(code: DocumentTypeCode) {
    const old = docsRef.current[code];
    if (old?.preview.previewUrl) URL.revokeObjectURL(old.preview.previewUrl);
    setDocs((prev) => {
      const next = { ...prev };
      delete next[code];
      return next;
    });
    setDateErrors((prev) => ({ ...prev, [code]: undefined }));
  }

  function setDocDate(code: DocumentTypeCode, date: string) {
    setDocs((prev) => {
      const draft = prev[code];
      return draft ? { ...prev, [code]: { ...draft, date } } : prev;
    });
    setDateErrors((prev) => ({ ...prev, [code]: undefined }));
  }

  function validate(current: number): boolean {
    if (current === 0) {
      const next: Errors = {};
      const name = fullNameError(form.full_name);
      const phone = phoneError(form.phone);
      const id = checkNationalId(form.national_id);
      if (name) next.full_name = name;
      if (phone) next.phone = phone;
      if (!id.ok) next.national_id = id.message;
      setErrors(next);
      return Object.keys(next).length === 0;
    }
    if (current === 1) {
      const next: Errors = {};
      if (!form.vehicle_type) next.vehicle_type = 'اختر وسيلة النقل';
      if (!form.zone_id) next.zone_id = 'اختر منطقة العمل';
      setErrors(next);
      return Object.keys(next).length === 0;
    }
    if (current === 2) {
      const missing: DocMap<string> = {};
      const badDates: DocMap<string> = {};
      for (const meta of docTypes) {
        const draft = docs[meta.code];
        if (!draft && documentRequirement(meta.code, vehicle) === 'apply') missing[meta.code] = `ارفع ${meta.label} للمتابعة`;
        if (draft) {
          const problem = documentDateError(meta.dateKind, draft.date, today);
          if (problem) badDates[meta.code] = problem;
        }
      }
      setDocErrors(missing);
      setDateErrors(badDates);
      return Object.keys(missing).length === 0 && Object.keys(badDates).length === 0;
    }
    const password = passwordError(form.password);
    setErrors(password ? { password } : {});
    return !password;
  }

  function goTo(target: number) {
    setDirection(target > step ? 1 : -1);
    setStep(target);
  }

  function goNext() {
    if (!validate(step)) return;
    goTo(Math.min(step + 1, STEPS.length - 1));
  }

  async function handleSubmit() {
    if (submitting) return;
    for (let index = 0; index < STEPS.length; index += 1) {
      if (!validate(index)) {
        goTo(index);
        return;
      }
    }

    const body = new FormData();
    body.append('vendor_id', vendor.id);
    body.append('full_name', form.full_name);
    body.append('phone', form.phone);
    body.append('national_id', form.national_id);
    body.append('vehicle_type', form.vehicle_type);
    body.append('zone_id', form.zone_id);
    body.append('password', form.password);
    for (const meta of docTypes) {
      const draft = docs[meta.code];
      if (!draft) continue;
      body.append(`doc_${meta.code}`, draft.file, draft.file.name);
      if (draft.date) body.append(`date_${meta.code}`, draft.date);
    }

    setSubmitProgress(0);
    setDuplicate(null);
    const response = await postFormWithProgress<SubmitResponse>('/api/applicants', body, setSubmitProgress);
    setSubmitProgress(null);
    const data = response.data;

    if (response.ok && data?.application_code) {
      const pendingDocs = docTypes
        .filter((meta) => !docs[meta.code] && documentRequirement(meta.code, vehicle) === 'activate')
        .map((meta) => meta.label);
      Object.values(docs).forEach((draft) => draft?.preview.previewUrl && URL.revokeObjectURL(draft.preview.previewUrl));
      setResult({ code: data.application_code, pendingDocs });
      return;
    }
    if (response.status === 0) {
      toast.error('تعذر الاتصال', 'تأكد من الإنترنت ثم أعد الإرسال. بياناتك ما زالت محفوظة هنا.');
      return;
    }
    if (data?.code === 'duplicate') {
      setDuplicate(data.error ?? 'سبق التقديم بهذه البيانات.');
      return;
    }
    const field = data?.field ?? '';
    const message = data?.error ?? 'لم يتم إرسال الطلب. حاول مرة أخرى.';
    if (field.startsWith('doc_') || field.startsWith('date_')) {
      const code = field.replace(/^(doc|date)_/, '') as DocumentTypeCode;
      if (field.startsWith('doc_')) setDocErrors((prev) => ({ ...prev, [code]: message }));
      else setDateErrors((prev) => ({ ...prev, [code]: message }));
      goTo(2);
      return;
    }
    if (field in STEP_OF_FIELD) {
      const key = field as FieldKey;
      setErrors((prev) => ({ ...prev, [key]: message }));
      goTo(STEP_OF_FIELD[key]);
      return;
    }
    toast.error('لم يتم إرسال الطلب', message);
  }

  if (result) {
    return <SuccessScreen code={result.code} pendingDocs={result.pendingDocs} slug={vendor.slug} />;
  }

  return (
    <Reveal className="max-w-xl mx-auto">
      <div className="rounded-lg border bg-background shadow-lg overflow-hidden">
        {/* Stepper (Sekka application progress) */}
        <div className="px-6 sm:px-8 pt-8">
          <div className="flex items-center justify-between gap-3 text-caption mb-3">
            <span className="text-muted-foreground">
              الخطوة <span className="tabular-nums text-foreground">{step + 1}</span> من {STEPS.length}
            </span>
            <span className="text-primary-strong">{STEPS[step].title}</span>
          </div>
          <ol className="grid grid-cols-4 gap-2" aria-label="خطوات التقديم">
            {STEPS.map((item, index) => (
              <li key={item.short} aria-current={index === step ? 'step' : undefined}>
                <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                  <motion.div
                    className="h-full rounded-full bg-primary"
                    initial={false}
                    animate={{ width: index <= step ? '100%' : '0%' }}
                    transition={{ duration: DURATION.slow, ease: EASE_OUT }}
                  />
                </div>
                <span className={cn('mt-2 block text-caption', index === step ? 'text-foreground' : 'font-normal text-muted-foreground')}>
                  {item.short}
                </span>
              </li>
            ))}
          </ol>
        </div>

        <div className="px-6 sm:px-8 py-8 overflow-hidden">
          <AnimatePresence mode="wait" custom={direction} initial={false}>
            <motion.div
              key={step}
              custom={direction}
              variants={{
                enter: (d: number) => ({ opacity: 0, x: d > 0 ? -28 : 28 }),
                center: { opacity: 1, x: 0 },
                exit: (d: number) => ({ opacity: 0, x: d > 0 ? 28 : -28 }),
              }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: DURATION.base, ease: EASE_OUT }}
            >
              <h3 className="text-h3 font-bold mb-1">{STEPS[step].title}</h3>
              <p className="text-small text-muted-foreground mb-6">{STEPS[step].desc}</p>

              {step === 0 && (
                <div className="space-y-5">
                  <Field label="الاسم بالكامل" required error={errors.full_name}>
                    {(a11y) => (
                      <Input
                        {...a11y}
                        value={form.full_name}
                        onChange={(e) => update('full_name', e.target.value)}
                        placeholder="مثال: محمد أحمد السيد"
                        autoComplete="name"
                      />
                    )}
                  </Field>
                  <Field label="رقم الموبايل" required error={errors.phone} hint="للتواصل معك ولمتابعة طلبك">
                    {(a11y) => (
                      <Input
                        {...a11y}
                        type="tel"
                        inputMode="tel"
                        dir="ltr"
                        value={form.phone}
                        onChange={(e) => update('phone', toWesternDigits(e.target.value))}
                        placeholder="01xxxxxxxxx"
                        autoComplete="tel"
                        className="tabular-nums"
                      />
                    )}
                  </Field>
                  <NationalIdField value={form.national_id} onChange={(digits) => update('national_id', digits)} error={errors.national_id} />
                </div>
              )}

              {step === 1 && (
                <div className="space-y-5">
                  <div>
                    <p className="text-small font-semibold mb-2">
                      وسيلة النقل <span className="text-danger-strong">*</span>
                    </p>
                    {/* Sekka vehicle type chips (single select) */}
                    <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="وسيلة النقل">
                      {vehicleOrder.map((v) => {
                        const active = form.vehicle_type === v;
                        return (
                          <button
                            key={v}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => chooseVehicle(v)}
                            className={cn(
                              'relative rounded-md border py-4 flex flex-col items-center gap-2 text-small font-semibold transition-colors duration-150',
                              active ? 'border-transparent bg-primary-soft text-primary-strong' : 'bg-card hover:bg-accent'
                            )}
                          >
                            {active && (
                              <motion.span
                                layoutId="vehicle-ring"
                                className="absolute inset-0 rounded-md border-2 border-primary"
                                transition={springSnappy}
                              />
                            )}
                            <span className="text-h2 leading-none" aria-hidden>
                              {VEHICLE_META[v].glyph}
                            </span>
                            {VEHICLE_META[v].label}
                          </button>
                        );
                      })}
                    </div>
                    {errors.vehicle_type && <FieldError className="mt-2">{errors.vehicle_type}</FieldError>}
                    {form.vehicle_type && (
                      <p className="mt-2 text-caption font-normal text-muted-foreground">
                        {form.vehicle_type === 'bicycle'
                          ? 'الدراجة لا تحتاج رخصة قيادة.'
                          : 'ستحتاج رخصة قيادة سارية قبل التفعيل.'}
                      </p>
                    )}
                  </div>
                  <Field label="منطقة العمل المفضلة" required error={errors.zone_id}>
                    {(a11y) => (
                      <Select {...a11y} value={form.zone_id} onChange={(e) => update('zone_id', e.target.value)}>
                        <option value="">اختر المنطقة…</option>
                        {zones.map((z) => (
                          <option key={z.id} value={z.id}>
                            {z.zone_name}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-5">
                  {/* Teal: verification and trust. */}
                  <Alert tone="teal" compact icon={<ShieldCheck size={16} />}>
                    مستنداتك محفوظة بشكل خاص ولا يراها إلا فريق التوظيف. نحذف من الصور بيانات الموقع والكاميرا قبل الإرسال.
                  </Alert>
                  {docTypes.map((meta) => {
                    const requirement = documentRequirement(meta.code, vehicle);
                    const draft = docs[meta.code];
                    return (
                      <section key={meta.code} aria-label={meta.label} className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-small font-bold">{meta.label}</h4>
                          {requirement !== 'hidden' && (
                            <span
                              className={cn(
                                'inline-flex h-6 items-center rounded-full px-2 text-caption',
                                requirement === 'apply' ? 'bg-urgent-soft text-urgent-strong' : 'bg-muted text-slate-700'
                              )}
                            >
                              {requirement === 'activate' ? 'يمكن رفعه لاحقًا' : REQUIREMENT_LABELS[requirement]}
                            </span>
                          )}
                        </div>
                        <FileDrop
                          id={`apply-doc-${meta.code}`}
                          label={meta.label}
                          file={draft?.preview ?? null}
                          status={preparing[meta.code] ? 'preparing' : 'idle'}
                          error={docErrors[meta.code]}
                          emptyHint={meta.hint}
                          disabled={submitting}
                          onFile={(picked) => void chooseDoc(meta.code, picked)}
                          onClear={() => removeDoc(meta.code)}
                        />
                        <AnimatePresence initial={false}>
                          {draft && meta.dateKind !== 'none' && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              transition={{ duration: DURATION.base, ease: EASE_OUT }}
                              className="overflow-hidden"
                            >
                              <Field label={DATE_LABELS[meta.dateKind]} required error={dateErrors[meta.code]} className="pt-1">
                                {(a11y) => (
                                  <Input
                                    {...a11y}
                                    type="date"
                                    dir="ltr"
                                    value={draft.date}
                                    max={meta.dateKind === 'issue' ? today : undefined}
                                    onChange={(e) => setDocDate(meta.code, e.target.value)}
                                    className="sm:max-w-[220px]"
                                  />
                                )}
                              </Field>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </section>
                    );
                  })}
                </div>
              )}

              {step === 3 && (
                <ReviewStep
                  form={form}
                  zones={zones}
                  docs={docs}
                  vehicle={vehicle}
                  errors={errors}
                  duplicate={duplicate}
                  slug={vendor.slug}
                  onEdit={goTo}
                  onPassword={(value) => update('password', value)}
                  onSubmit={() => void handleSubmit()}
                />
              )}
            </motion.div>
          </AnimatePresence>

          <AnimatePresence>
            {submitting && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="mt-6">
                  <div className="flex items-center justify-between gap-3 text-caption mb-2">
                    <span>{(submitProgress ?? 0) < 1 ? 'جارٍ رفع بياناتك ومستنداتك…' : 'جارٍ تسجيل الطلب…'}</span>
                    <span className="tabular-nums text-muted-foreground">{Math.round((submitProgress ?? 0) * 100)}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <motion.div
                      className="h-full rounded-full bg-primary"
                      animate={{ width: `${Math.max(4, (submitProgress ?? 0) * 100)}%` }}
                      transition={{ duration: DURATION.base, ease: EASE_OUT }}
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex items-center justify-between mt-8">
            {step > 0 ? (
              <Button variant="ghost" onClick={() => goTo(step - 1)} disabled={submitting}>
                <ChevronRight size={16} /> السابق
              </Button>
            ) : (
              <span />
            )}
            {step < STEPS.length - 1 ? (
              <Button onClick={goNext} disabled={step === 2 && Object.values(preparing).some(Boolean)}>
                التالي <ChevronLeft size={16} />
              </Button>
            ) : (
              <Button onClick={() => void handleSubmit()} loading={submitting}>
                {submitting ? 'جارٍ الإرسال' : 'إرسال الطلب'} {!submitting && <Check size={16} />}
              </Button>
            )}
          </div>
        </div>
      </div>
    </Reveal>
  );
}

function ReviewStep({
  form,
  zones,
  docs,
  vehicle,
  errors,
  duplicate,
  slug,
  onEdit,
  onPassword,
  onSubmit,
}: {
  form: FormState;
  zones: ServiceZone[];
  docs: DocMap<DocDraft>;
  vehicle: VehicleType;
  errors: Errors;
  duplicate: string | null;
  slug: string;
  onEdit: (step: number) => void;
  onPassword: (value: string) => void;
  onSubmit: () => void;
}) {
  const preview = previewNationalId(form.national_id);
  const age = preview.birthDate ? ageOn(preview.birthDate, cairoToday()) : null;
  const zone = zones.find((z) => z.id === form.zone_id);
  const docTypes = applicableDocuments(vehicle);

  return (
    <div className="space-y-4">
      <AnimatePresence>
        {duplicate && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <Alert
              tone="warning"
              role="alert"
              icon={<TriangleAlert size={18} />}
              title={duplicate}
              action={
                <Button size="sm" asChild>
                  <Link href={`/v/${slug}/track`}>
                    <Radar size={16} /> تابع طلبك الحالي
                  </Link>
                </Button>
              }
            />
          </motion.div>
        )}
      </AnimatePresence>

      <ReviewCard title="بياناتك" onEdit={() => onEdit(0)}>
        <ReviewRow label="الاسم" value={form.full_name.trim()} />
        <ReviewRow label="الموبايل" value={form.phone} ltr />
        <ReviewRow label="الرقم القومي" value={formatNationalId(preview.digits)} ltr />
        {preview.birthDate && (
          <ReviewRow label="تاريخ الميلاد" value={`${formatIsoDate(preview.birthDate)}${age !== null ? ` · ${formatAge(age)}` : ''}`} />
        )}
        {preview.governorateCode && (
          <ReviewRow label="محافظة الميلاد" value={governorateName(preview.governorateCode) ?? `كود ${preview.governorateCode}`} />
        )}
      </ReviewCard>

      <ReviewCard title="العمل" onEdit={() => onEdit(1)}>
        <ReviewRow label="وسيلة النقل" value={form.vehicle_type ? VEHICLE_META[form.vehicle_type].label : '—'} />
        <ReviewRow label="المنطقة" value={zone?.zone_name ?? '—'} />
      </ReviewCard>

      <ReviewCard title="المستندات" onEdit={() => onEdit(2)}>
        {docTypes.map((meta) => (
          <div key={meta.code} className="flex items-center justify-between gap-3 py-2 text-small">
            <span className="text-muted-foreground">{meta.label}</span>
            {docs[meta.code] ? (
              <span className="inline-flex items-center gap-1 text-caption text-success-strong">
                <FileCheck2 size={14} aria-hidden /> مرفق
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-caption text-muted-foreground">
                <Clock size={14} aria-hidden /> لاحقًا من صفحة المتابعة
              </span>
            )}
          </div>
        ))}
      </ReviewCard>

      <div className="rounded-md border bg-card p-4 space-y-4">
        <div className="flex gap-2 text-caption font-normal text-muted-foreground">
          <KeyRound size={16} className="shrink-0 text-primary-strong" aria-hidden />
          <p>اختر كلمة مرور تتذكرها. ستتابع بها طلبك وترفع باقي المستندات مع كود الطلب ورقم موبايلك.</p>
        </div>
        <Field label="كلمة المرور" required error={errors.password} hint="4 أحرف أو أرقام على الأقل">
          {(a11y) => (
            <Input
              {...a11y}
              type="password"
              value={form.password}
              onChange={(e) => onPassword(e.target.value)}
              autoComplete="new-password"
              onKeyDown={(e) => e.key === 'Enter' && onSubmit()}
            />
          )}
        </Field>
      </div>
    </div>
  );
}

function ReviewCard({ title, onEdit, children }: { title: string; onEdit: () => void; children: React.ReactNode }) {
  return (
    <section className="rounded-md border bg-card p-4">
      <div className="flex items-center justify-between gap-2 mb-1">
        <h4 className="text-small font-bold">{title}</h4>
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex h-9 items-center gap-1 rounded-sm px-3 text-caption text-muted-foreground hover:bg-accent hover:text-foreground transition-colors duration-150"
        >
          <Pencil size={14} aria-hidden /> تعديل
        </button>
      </div>
      <div className="divide-y">{children}</div>
    </section>
  );
}

function ReviewRow({ label, value, ltr = false }: { label: string; value: string; ltr?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2 text-small">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className={cn('font-semibold truncate', ltr && 'tabular-nums')} dir={ltr ? 'ltr' : undefined}>
        {value || '—'}
      </span>
    </div>
  );
}

function SuccessScreen({ code, pendingDocs, slug }: { code: string; pendingDocs: string[]; slug: string }) {
  const toast = useToast();

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      toast.success('تم نسخ الكود', 'احتفظ به لمتابعة طلبك.');
    } catch {
      toast.error('تعذر النسخ');
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: DURATION.slow, ease: EASE_OUT }}
      className="max-w-xl mx-auto rounded-lg border bg-background shadow-lg p-8 sm:p-10 text-center"
    >
      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 18, delay: 0.1 }}
        className="size-16 rounded-full mx-auto mb-6 flex items-center justify-center bg-success-soft text-success-strong"
      >
        <PartyPopper size={28} />
      </motion.div>
      <h3 className="text-h2 font-bold mb-2">تم استلام طلبك</h3>
      <p className="text-body text-muted-foreground mb-8">احتفظ بكود التقديم. ستحتاجه مع رقم موبايلك وكلمة المرور لمتابعة طلبك.</p>

      <button
        type="button"
        onClick={copyCode}
        className="group inline-flex items-center gap-3 rounded-md border-2 border-dashed border-primary/50 px-6 py-4 mb-8 transition-colors duration-150 hover:bg-card"
        aria-label={`نسخ الكود ${code}`}
      >
        <span className="text-h2 font-extrabold tabular-nums tracking-wide" dir="ltr">
          {code}
        </span>
        <Copy size={18} className="text-muted-foreground group-hover:text-foreground" />
      </button>

      {pendingDocs.length > 0 && (
        <Alert tone="info" title="باقي مستندات التفعيل" className="mb-8 text-start">
          {pendingDocs.join('، ')}. ارفعها من صفحة متابعة الطلب عندما تكون جاهزة.
        </Alert>
      )}

      <div className="flex flex-col sm:flex-row gap-2 justify-center">
        <Button size="lg" asChild>
          <Link href={`/v/${slug}/track?code=${encodeURIComponent(code)}`}>
            <Radar size={16} /> متابعة حالة الطلب
          </Link>
        </Button>
        <Button size="lg" variant="outline" asChild>
          <a href="#top">العودة للصفحة</a>
        </Button>
      </div>
      <p className="mt-6 text-caption font-normal text-muted-foreground">سيتواصل معك مشرف من الشركة خلال 24 ساعة عمل.</p>
    </motion.div>
  );
}
