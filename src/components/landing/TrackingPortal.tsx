'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, FileText, LogOut, MessageCircle, MessageSquare, Phone, ShieldCheck, UserRound, Wallet } from 'lucide-react';
import type { ApplicantNote, ApplicantStatus, DocumentTypeCode, DocumentView, Supervisor, TrackedApplicant, Vendor } from '@/types';
import { cn, formatDate, timeAgo } from '@/lib/utils';
import { JOURNEY_STEPS, STATUS_META, VEHICLE_META } from '@/lib/constants';
import { DURATION, EASE_OUT, fadeUp, staggerContainer } from '@/lib/motion';
import { toWesternDigits } from '@/lib/egypt/digits';
import { whatsappLink } from '@/lib/egypt/mobile';
import { cairoToday } from '@/lib/egypt/national-id';
import { summarizeDocuments, applicableDocuments, documentRequirement, documentStatus } from '@/lib/documents';
import { postFormWithProgress } from '@/lib/uploads/client';
import { UPLOAD_ERROR_MESSAGES } from '@/lib/uploads/limits';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Input';
import { ApplicantStatusBadge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Primitives';
import { Pattern } from '@/components/ui/Pattern';
import { TenantBrandMark } from '@/components/brand/TenantBrandMark';
import { Logo } from '@/components/brand/Logo';
import { DocumentList, type UploadDocumentFn } from '@/components/documents/DocumentList';

// Runs inside the vendor page's theme scope: `primary` is the vendor's color.

interface TrackResult {
  applicant: TrackedApplicant;
  supervisor: Supervisor | null;
  notes: ApplicantNote[];
  documents: DocumentView[];
  /** Signed 2-hour session that authorizes uploads. */
  token: string;
}

export function TrackingPortal({ vendor, initialCode }: { vendor: Vendor; initialCode: string }) {
  const [code, setCode] = useState(initialCode);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [result, setResult] = useState<TrackResult | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, phone, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'البيانات غير صحيحة');
        return;
      }
      setResult(data);
    } catch {
      setError('تعذر الاتصال بالخادم. تأكد من اتصالك وحاول مرة أخرى.');
    } finally {
      setLoading(false);
    }
  }

  function logout(message = '') {
    setResult(null);
    setPassword('');
    setError(message);
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="relative z-10 h-16 border-b bg-card/85 backdrop-blur">
        <div className="max-w-3xl mx-auto px-5 h-full flex items-center justify-between gap-2">
          <Link href={`/v/${vendor.slug}`} className="flex min-w-0 flex-1 items-center gap-2 rounded-sm">
            <TenantBrandMark vendor={vendor} size="md" />
            <span className="text-body font-bold truncate">{vendor.company_name}</span>
          </Link>
          <Logo variant="horizontal" size="sm" />
          {result ? (
            <Button variant="ghost" size="icon-sm" onClick={() => logout()} aria-label="خروج" title="خروج">
              <LogOut size={16} />
            </Button>
          ) : (
            <Link
              href={`/v/${vendor.slug}`}
              aria-label="صفحة التقديم"
              title="صفحة التقديم"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground transition-colors duration-150"
            >
              <ArrowRight size={16} />
            </Link>
          )}
        </div>
      </header>

      <div className="relative flex-1 overflow-hidden">
        {/* Dots pattern: live tracking, at low contrast. */}
        <Pattern name="dots" fade="radial" className="text-navy/[0.09]" />
        <div className="relative max-w-3xl w-full mx-auto px-5 py-10 lg:py-16">
          <AnimatePresence mode="wait">
            {result ? (
              <motion.div
                key="status"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: DURATION.slow, ease: EASE_OUT }}
              >
                <StatusView
                  result={result}
                  vendor={vendor}
                  onSessionExpired={() => logout('انتهت جلستك بعد ساعتين من الدخول. سجّل الدخول مرة أخرى لإكمال رفع المستندات.')}
                />
              </motion.div>
            ) : (
              <motion.div
                key="login"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: DURATION.slow, ease: EASE_OUT }}
                className="max-w-md mx-auto"
              >
                <div className="rounded-lg border bg-card shadow-lg p-6 sm:p-8">
                  <div className="size-12 rounded-md flex items-center justify-center mb-6 bg-primary-soft text-primary-strong">
                    <ShieldCheck size={22} />
                  </div>
                  <h1 className="text-h2 font-bold mb-2">تابع طلبك وارفع مستنداتك</h1>
                  <p className="text-small text-muted-foreground mb-8">
                    أدخل البيانات التي استخدمتها عند التقديم. نحميها بكلمة المرور التي اخترتها.
                  </p>

                  <form onSubmit={handleLogin} className="space-y-4">
                    {/* U+2066…U+2069 isolate the Latin code so it keeps its "#" in front inside Arabic text. */}
                    <Field label="كود التقديم" required hint={'يبدأ بـ #، مثل \u2066#AMZ-1004\u2069'}>
                      {(a11y) => (
                        <Input
                          {...a11y}
                          dir="ltr"
                          value={code}
                          onChange={(e) => setCode(toWesternDigits(e.target.value).toUpperCase())}
                          placeholder="#AMZ-0000"
                          className="tabular-nums tracking-wide"
                          autoFocus={!initialCode}
                        />
                      )}
                    </Field>
                    <Field label="رقم الموبايل" required>
                      {(a11y) => (
                        <Input
                          {...a11y}
                          type="tel"
                          inputMode="tel"
                          dir="ltr"
                          value={phone}
                          onChange={(e) => setPhone(toWesternDigits(e.target.value))}
                          placeholder="01xxxxxxxxx"
                          className="tabular-nums"
                          autoFocus={Boolean(initialCode)}
                        />
                      )}
                    </Field>
                    <Field label="كلمة المرور" required>
                      {(a11y) => (
                        <Input {...a11y} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
                      )}
                    </Field>

                    <AnimatePresence>
                      {error && (
                        <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                          <Alert tone="danger" role="alert">
                            {error}
                          </Alert>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <Button type="submit" size="lg" className="w-full" loading={loading} disabled={!code || !phone || !password}>
                      عرض حالة الطلب
                    </Button>
                  </form>
                </div>
                <p className="text-center text-small text-muted-foreground mt-6">
                  لم تقدّم بعد؟{' '}
                  <Link href={`/v/${vendor.slug}#apply`} className="font-semibold text-primary-strong underline underline-offset-4">
                    قدّم الآن
                  </Link>
                </p>
                <p className="text-center text-small text-muted-foreground mt-2">
                  مندوب مفعّل ومعك اسم مستخدم؟{' '}
                  <Link href={`/v/${vendor.slug}/portal/login`} className="font-semibold text-primary-strong underline underline-offset-4">
                    ادخل البورتال
                  </Link>
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      <footer className="border-t bg-card px-5 py-4">
        <Link href="/" className="mx-auto flex min-h-11 w-fit items-center gap-2 rounded-sm text-caption text-muted-foreground hover:text-foreground" aria-label="مشغّل بواسطة eCourier">
          <Logo variant="icon" size="sm" decorative />
          <span>مشغّل بواسطة إي كورير</span>
        </Link>
      </footer>
    </div>
  );
}

// ============================================================
// Status view
// ============================================================
function StatusView({ result, vendor, onSessionExpired }: { result: TrackResult; vendor: Vendor; onSessionExpired: () => void }) {
  const { applicant, supervisor, notes } = result;
  const meta = STATUS_META[applicant.status];
  const isRejected = applicant.status === 'rejected';
  const currentIndex = JOURNEY_STEPS.indexOf(applicant.status as ApplicantStatus);
  const progress = isRejected ? 100 : (currentIndex / (JOURNEY_STEPS.length - 1)) * 100;
  const today = useMemo(() => cairoToday(), []);

  const [documents, setDocuments] = useState<Partial<Record<DocumentTypeCode, DocumentView>>>(() =>
    Object.fromEntries(result.documents.map((view) => [view.type, view]))
  );
  const summary = summarizeDocuments(applicant.vehicle_type, documents, today);
  const missingLabels = applicableDocuments(applicant.vehicle_type)
    .filter((type) => documentStatus(documentRequirement(type.code, applicant.vehicle_type), documents[type.code], today) === 'missing')
    .map((type) => type.label);

  const upload: UploadDocumentFn = async (type, file, date, onProgress) => {
    const body = new FormData();
    body.append('token', result.token);
    body.append('type', type);
    body.append('date', date);
    body.append('file', file, file.name);
    const response = await postFormWithProgress<{ document?: DocumentView; error?: string }>('/api/track/documents', body, onProgress);
    if (response.ok && response.data?.document) {
      const view = response.data.document;
      setDocuments((prev) => ({ ...prev, [type]: view }));
      return { ok: true, view };
    }
    if (response.status === 401) {
      onSessionExpired();
      return { ok: false, error: 'انتهت جلستك. سجّل الدخول مرة أخرى.' };
    }
    return { ok: false, error: response.data?.error ?? UPLOAD_ERROR_MESSAGES.failed };
  };

  const documentsNote = isRejected
    ? 'الطلب مغلق، لا يلزم رفع مستندات.'
    : summary.expired > 0
      ? 'أحد مستنداتك منتهي الصلاحية. ارفع النسخة المجددة من هنا.'
      : missingLabels.length > 0
        ? `ناقص: ${missingLabels.join('، ')}. ارفعها من هنا وتصل لفريق التوظيف فورًا.`
        : 'كل المستندات المطلوبة وصلت لفريق التوظيف.';

  return (
    <motion.div variants={staggerContainer(0.08)} initial="hidden" animate="show" className="space-y-5">
      {/* Summary */}
      <motion.section variants={fadeUp} className="rounded-md border bg-card shadow-sm p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4">
            <Avatar name={applicant.full_name} size="xl" />
            <div>
              <p className="text-caption font-normal text-muted-foreground">أهلاً</p>
              <h1 className="text-h2 font-bold">{applicant.full_name}</h1>
              <p className="text-caption font-normal text-muted-foreground tabular-nums mt-1" dir="ltr">
                {applicant.application_code}
              </p>
            </div>
          </div>
          <ApplicantStatusBadge status={applicant.status} />
        </div>

        <div className={cn('mt-6 rounded-md p-4 flex gap-3 text-small', meta.soft, meta.text)}>
          <span className="flex h-[1.55em] shrink-0 items-center" aria-hidden>
            <span className={cn('size-2 rounded-full', meta.dot)} />
          </span>
          <p className="font-medium">{meta.applicantHint}</p>
        </div>
        {/* Couriers with a portal account: their weekly payslips and services live in the portal. */}
        {applicant.has_portal_account && (
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-md border bg-subtle p-4">
            <div className="flex items-center gap-3">
              <span className="size-10 shrink-0 rounded-sm bg-primary-soft text-primary-strong flex items-center justify-center">
                <Wallet size={18} />
              </span>
              <div>
                <p className="text-small font-bold">لديك حساب في بورتال المندوب</p>
                <p className="text-caption font-normal text-muted-foreground">
                  حساباتك الأسبوعية وخدماتك هناك. اسم المستخدم: <span dir="ltr">{applicant.portal_username}</span>
                </p>
              </div>
            </div>
            <Button asChild size="sm" className="sm:shrink-0">
              <Link href={`/v/${vendor.slug}/portal/login`}>
                دخول البورتال <ArrowLeft size={16} />
              </Link>
            </Button>
          </div>
        )}
      </motion.section>

      {/* Application journey progress */}
      {!isRejected && (
        <motion.section variants={fadeUp} className="rounded-md border bg-card shadow-sm p-6 sm:p-8">
          <h2 className="text-h3 mb-6">رحلة طلبك</h2>
          {/* Five equal columns put step centers at 10%…90%; the track spans exactly that range
              and fills from the inline-start (right in RTL), where the journey begins. */}
          <div className="relative">
            <div className="absolute top-4 inset-x-[10%] h-1 rounded-full bg-muted" aria-hidden />
            <motion.div
              className="absolute top-4 start-[10%] h-1 rounded-full bg-primary"
              initial={{ width: 0 }}
              animate={{ width: `${progress * 0.8}%` }}
              transition={{ duration: 1, ease: EASE_OUT, delay: 0.2 }}
              aria-hidden
            />
            <ol className="relative grid grid-cols-5">
              {JOURNEY_STEPS.map((status, i) => {
                const done = i < currentIndex;
                const current = i === currentIndex;
                return (
                  <li key={status} className="flex flex-col items-center text-center">
                    <motion.span
                      initial={{ scale: 0.8, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ delay: 0.2 + i * 0.12, type: 'spring', stiffness: 300, damping: 20 }}
                      className={cn(
                        'size-9 rounded-full flex items-center justify-center text-caption font-bold border-4 border-card shadow-sm',
                        done || current ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                      )}
                      aria-current={current ? 'step' : undefined}
                    >
                      {done ? <Check size={14} /> : i + 1}
                    </motion.span>
                    <span className={cn('mt-2 text-caption', current ? 'text-foreground' : 'font-normal text-muted-foreground')}>
                      {STATUS_META[status].short}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        </motion.section>
      )}

      {/* Documents */}
      <motion.section variants={fadeUp} className="rounded-md border bg-card shadow-sm p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="text-h3 flex items-center gap-2">
              <FileText size={18} /> مستنداتك
            </h2>
            <p className="text-caption font-normal text-muted-foreground mt-2">{documentsNote}</p>
          </div>
          <ProgressRing value={summary.uploaded} total={summary.applicable} />
        </div>
        <DocumentList
          vehicle={applicant.vehicle_type}
          documents={documents}
          audience="applicant"
          canUpload={!isRejected}
          onUpload={upload}
        />
      </motion.section>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        {/* Supervisor */}
        <motion.section variants={fadeUp} className="rounded-md border bg-card shadow-sm p-6 sm:p-8">
          <h2 className="text-h3 mb-4">مشرفك</h2>
          {supervisor ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <Avatar name={supervisor.name} size="lg" />
                <div>
                  <p className="text-body font-bold">{supervisor.name}</p>
                  <p className="text-small text-muted-foreground tabular-nums" dir="ltr">
                    {supervisor.phone}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" asChild>
                  <a href={`tel:${supervisor.phone}`}>
                    <Phone size={16} /> اتصال
                  </a>
                </Button>
                <Button asChild>
                  <a href={whatsappLink(supervisor.phone)} target="_blank" rel="noreferrer">
                    <MessageCircle size={16} /> واتساب
                  </a>
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-md border border-dashed border-border-strong p-4 text-small text-muted-foreground">
              <UserRound size={18} className="shrink-0" />
              لم يُعيَّن مشرف بعد. سيظهر هنا اسمه ورقمه بمجرد تعيينه.
            </div>
          )}
        </motion.section>

        {/* Details */}
        <motion.section variants={fadeUp} className="rounded-md border bg-card shadow-sm p-6 sm:p-8">
          <h2 className="text-h3 mb-4">بيانات الطلب</h2>
          <dl className="space-y-3 text-small">
            <Row label="وسيلة النقل" value={VEHICLE_META[applicant.vehicle_type].label} />
            <Row label="تاريخ التقديم" value={formatDate(applicant.created_at)} />
            <Row label="آخر تحديث" value={timeAgo(applicant.updated_at)} />
            <Row label="رقم الموبايل" value={applicant.phone} ltr />
          </dl>
        </motion.section>
      </div>

      {/* Messages */}
      <motion.section variants={fadeUp} className="rounded-md border bg-card shadow-sm p-6 sm:p-8">
        <h2 className="text-h3 mb-4 flex items-center gap-2">
          <MessageSquare size={18} /> رسائل من فريق {vendor.company_name}
        </h2>
        {notes.length === 0 ? (
          <p className="text-small text-muted-foreground rounded-md border border-dashed border-border-strong p-4 text-center">
            لا توجد رسائل بعد. سيصلك هنا أي تحديث من الفريق.
          </p>
        ) : (
          <ul className="space-y-3">
            {notes.map((n) => (
              <li key={n.id} className="rounded-md bg-subtle border p-4 text-small">
                <div className="flex items-center justify-between gap-3 mb-2">
                  <span className="text-caption font-bold">{n.author_name}</span>
                  <span className="text-caption font-normal text-muted-foreground">{timeAgo(n.created_at)}</span>
                </div>
                <p className="text-foreground">{n.message}</p>
              </li>
            ))}
          </ul>
        )}
      </motion.section>
    </motion.div>
  );
}

/** Animated ring: documents uploaded out of documents asked for. */
function ProgressRing({ value, total }: { value: number; total: number }) {
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const fraction = total > 0 ? value / total : 0;
  return (
    <div className="relative size-14 shrink-0" role="img" aria-label={`${value} من ${total} مستندات مرفوعة`}>
      <svg viewBox="0 0 56 56" className="size-14 -rotate-90" aria-hidden>
        <circle cx="28" cy="28" r={radius} fill="none" className="stroke-muted" strokeWidth="5" />
        <motion.circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          className="stroke-primary"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: circumference * (1 - fraction) }}
          transition={{ duration: 0.9, ease: EASE_OUT }}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-caption font-extrabold tabular-nums" dir="ltr" aria-hidden>
        {value}/{total}
      </span>
    </div>
  );
}

function Row({ label, value, ltr = false }: { label: string; value: string; ltr?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b last:border-0 pb-3 last:pb-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn('font-semibold', ltr && 'tabular-nums')} dir={ltr ? 'ltr' : undefined}>
        {value}
      </dd>
    </div>
  );
}
