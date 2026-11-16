'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  ClipboardCheck,
  ExternalLink,
  ImageUp,
  Layers,
  ListChecks,
  Palette,
  Pencil,
  Plus,
  Rocket,
  RotateCcw,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { BillingInterval, EntitlementValue, EntitlementValues, Plan, Vendor } from '@/types';
import { cn, contrastText, formatDate, isEgyptianPhone, vendorThemeProps } from '@/lib/utils';
import { DEFAULT_TENANT_THEME_COLOR, THEME_PRESETS } from '@/lib/constants';
import { formatPiasters } from '@/lib/money';
import { addBillingInterval, annualSavingsPercent, listPriceFor } from '@/lib/platform/billing';
import { ENTITLEMENTS, ENTITLEMENT_GROUP_LABELS, LIMIT_MAX, type EntitlementKey } from '@/lib/platform/entitlements';
import { normalizeCouponCode } from '@/lib/platform/coupons';
import { REASON_MAX, THEME_COLOR_PATTERN, normalizeSlug, slugProblem } from '@/lib/platform/rules';
import {
  EMPTY_PROFILE,
  WIZARD_STEPS,
  brandingProblems,
  entitlementDeviations,
  entitlementProblems,
  planEntitlementValues,
  planProblems,
  problemKeyOf,
  profileProblems,
  provisionBody,
  stepOfField,
  type Problems,
  type WizardPlanChoice,
  type WizardProfile,
  type WizardStep,
} from '@/lib/platform/onboarding';
import { adminFetch } from '@/lib/platform/client';
import { readErrorMessage } from '@/lib/staff/client';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Field, FieldError, Input, Textarea } from '@/components/ui/Input';
import { Alert } from '@/components/ui/Alert';
import { Switch } from '@/components/ui/Switch';
import { Avatar, ProgressBar, SegmentedControl } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/Toast';
import { CredentialsHandoff, type IssuedCredentials } from '../CredentialsHandoff';
import { Logo } from '@/components/brand/Logo';
import { describeEntitlement } from '../EntitlementsEditor';
import { TD, TH, THEAD_ROW, TR } from '../table-styles';

/**
 * Onboarding wizard (screens.md §4): company profile, plan, branding, entitlements, review & create.
 * Each step is checked before moving on (src/lib/platform/onboarding.ts); POST /api/admin/tenants
 * re-validates everything and provisions the tenant, subscription, coupon, overrides and owner in
 * one call. The logo is uploaded right after, to the tenant that now exists.
 */

const STEP_META: Record<WizardStep, { label: string; description: string; icon: LucideIcon }> = {
  profile: { label: 'بيانات الشركة', description: 'اسم الشركة ورابط صفحة التقديم، وبيانات المالك الذي سيدير حسابها.', icon: Building2 },
  plan: { label: 'الباقة', description: 'الباقة وفترة الدفع، وهل تبدأ الشركة بتجربة مجانية أو باشتراك مدفوع.', icon: Layers },
  branding: { label: 'الهوية', description: 'الشعار ولون صفحة التقديم. يمكن تغييرهما لاحقًا من ملف الشركة.', icon: Palette },
  entitlements: { label: 'المزايا', description: 'ما تفتحه الباقة لهذه الشركة. أي تعديل هنا يُحفظ كتجاوز خاص بها مع سببه.', icon: ListChecks },
  review: { label: 'المراجعة والإنشاء', description: 'راجع كل شيء قبل الإنشاء. بعده تظهر كلمة مرور المالك المؤقتة مرة واحدة.', icon: ClipboardCheck },
};

const DAY_MS = 24 * 60 * 60 * 1000;
const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
/** Mirrors MAX_LOGO_BYTES in src/lib/branding/logo.ts (a server module). */
const LOGO_MAX_BYTES = 2 * 1024 * 1024;

type ChoiceState = Omit<WizardPlanChoice, 'coupon_applied'>;
type SlugCheck = { slug: string; state: 'checking' | 'available' | 'taken' | 'unknown'; message: string | null };
type CouponPreview = { ok: true; code: string; planId: string; interval: BillingInterval; discount: number } | { ok: false; code: string; error: string };
type PreviewAnswer = { ok: true; code: string; list_piasters: number; discount_piasters: number; net_piasters: number } | { ok: false; error: string };
interface Created {
  vendor: Vendor;
  start: 'trial' | 'paid';
  logoProblem: string | null;
}

function without(problems: Problems, key: string): Problems {
  if (!(key in problems)) return problems;
  const next = { ...problems };
  delete next[key];
  return next;
}

async function checkSlug(slug: string): Promise<SlugCheck> {
  const result = await adminFetch<{ available: boolean; problem: string | null }>(`/api/admin/tenants/slug-check?slug=${encodeURIComponent(slug)}`, { method: 'GET' });
  if (!result.ok) return { slug, state: 'unknown', message: result.error };
  return { slug, state: result.data.available ? 'available' : 'taken', message: result.data.problem };
}

/** Returns the problem, or null once stored. No 401 redirect here: the success screen must stay up. */
async function uploadLogo(vendorId: string, file: File): Promise<string | null> {
  const body = new FormData();
  body.append('file', file, file.name);
  body.append('reason', 'شعار مرفوع أثناء إنشاء الشركة');
  try {
    const res = await fetch(`/api/admin/tenants/${vendorId}/logo`, { method: 'POST', body });
    return res.ok ? null : await readErrorMessage(res, 'تعذر رفع الشعار');
  } catch {
    return 'تعذر الاتصال بالخادم';
  }
}

function useObjectUrl(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

function countLabel(count: number): string {
  return count === 1 ? 'ميزة واحدة' : count === 2 ? 'ميزتين' : `${count} مزايا`;
}

export function TenantWizard({ plans }: { plans: Plan[] }) {
  // Remounting with a new key is the "add another company" reset.
  const [round, setRound] = useState(0);
  return <Wizard key={round} plans={plans} onRestart={() => setRound((r) => r + 1)} />;
}

function Wizard({ plans, onRestart }: { plans: Plan[]; onRestart: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0);
  const [profile, setProfile] = useState<WizardProfile>(EMPTY_PROFILE);
  const [slugCheck, setSlugCheck] = useState<SlugCheck | null>(null);
  const [choice, setChoice] = useState<ChoiceState>({ plan_id: null, interval: 'monthly', start: 'trial', trial_days: '14', coupon_input: '' });
  const [coupon, setCoupon] = useState<CouponPreview | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [themeColor, setThemeColor] = useState<string>(DEFAULT_TENANT_THEME_COLOR);
  const [logo, setLogo] = useState<File | null>(null);
  const [chosen, setChosen] = useState<EntitlementValues>({});
  const [overridesReason, setOverridesReason] = useState('');
  const [problems, setProblems] = useState<Problems>({});
  const [focusTick, setFocusTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);
  const [issued, setIssued] = useState<IssuedCredentials | null>(null);
  const slugSeq = useRef(0);
  const couponSeq = useRef(0);
  const topRef = useRef<HTMLDivElement>(null);

  const plan = plans.find((p) => p.id === choice.plan_id) ?? null;
  const couponApplied = coupon?.ok && coupon.planId === choice.plan_id && coupon.interval === choice.interval ? coupon.code : null;
  const discount = couponApplied && coupon?.ok ? coupon.discount : 0;
  const planChoice: WizardPlanChoice = { ...choice, coupon_applied: couponApplied };
  const deviations = useMemo(() => (plan ? entitlementDeviations(plan.entitlements, chosen) : {}), [plan, chosen]);
  const logoUrl = useObjectUrl(logo);
  const dirty = !created && (Object.values(profile).some((v) => v.trim() !== '') || choice.plan_id !== null || logo !== null);

  // Leaving with unsaved input asks first (reload, tab close, typed URL).
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // Live slug availability, debounced; a stale answer is dropped by the sequence number.
  useEffect(() => {
    const slug = normalizeSlug(profile.slug);
    slugSeq.current += 1;
    const seq = slugSeq.current;
    if (!slug || slugProblem(slug)) {
      setSlugCheck(null);
      return;
    }
    setSlugCheck({ slug, state: 'checking', message: null });
    const timer = window.setTimeout(async () => {
      const result = await checkSlug(slug);
      if (seq === slugSeq.current) setSlugCheck(result);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [profile.slug]);

  // Move focus to the first invalid control once the problems have rendered.
  useEffect(() => {
    if (focusTick > 0) topRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [focusTick]);

  // A coupon accepted for one plan or interval is checked again for the new one.
  useEffect(() => {
    if (coupon && choice.plan_id) void previewCoupon(coupon.code);
    // Runs on plan or interval changes only; previewCoupon reads the current state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice.plan_id, choice.interval]);

  function show(found: Problems) {
    setProblems(found);
    setFocusTick((t) => t + 1);
  }

  /** Editing a field clears its problem, so a fixed value never keeps showing the old message. */
  function clearChanged<T extends object>(before: T, after: T, rename: Record<string, string> = {}) {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    const changed = [...keys].filter((key) => before[key as keyof T] !== after[key as keyof T]).map((key) => rename[key] ?? key);
    if (changed.length > 0) setProblems((p) => changed.reduce(without, p));
  }

  function updateProfile(next: WizardProfile) {
    clearChanged(profile, next);
    setProfile(next);
  }

  function updateChoice(next: ChoiceState) {
    clearChanged(choice, next, { coupon_input: 'coupon_code' });
    setChoice(next);
  }

  function updateColor(color: string) {
    setProblems((p) => without(p, 'theme_color'));
    setThemeColor(color);
  }

  function updateChosen(next: EntitlementValues) {
    clearChanged(chosen, next);
    setChosen(next);
  }

  function updateReason(reason: string) {
    setProblems((p) => without(p, 'overrides_reason'));
    setOverridesReason(reason);
  }

  function goTo(index: number) {
    setStep(index);
    setReached((r) => Math.max(r, index));
    setProblems({});
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function problemsOf(index: number, slugState: SlugCheck | null = slugCheck): Problems {
    switch (WIZARD_STEPS[index]) {
      case 'profile': {
        const found = profileProblems(profile, isEgyptianPhone);
        if (!found.slug && slugState && slugState.slug === normalizeSlug(profile.slug) && slugState.state === 'taken') found.slug = slugState.message ?? 'هذا الرابط مستخدم لشركة أخرى';
        return found;
      }
      case 'plan':
        return planProblems(planChoice);
      case 'branding':
        return brandingProblems(themeColor);
      case 'entitlements':
        return entitlementProblems(deviations, overridesReason);
      default:
        return {};
    }
  }

  async function next() {
    let slugState = slugCheck;
    if (WIZARD_STEPS[step] === 'profile') {
      // Do not move on while the availability answer for this exact slug is still pending.
      const slug = normalizeSlug(profile.slug);
      if (!slugProblem(slug) && (!slugState || slugState.slug !== slug || slugState.state === 'checking')) {
        setBusy(true);
        slugSeq.current += 1;
        slugState = await checkSlug(slug);
        setSlugCheck(slugState);
        setBusy(false);
      }
    }
    const found = problemsOf(step, slugState);
    if (Object.keys(found).length > 0) return show(found);
    goTo(step + 1);
  }

  async function previewCoupon(raw: string) {
    const code = normalizeCouponCode(raw);
    if (!code) return;
    if (!choice.plan_id) return show({ coupon_code: 'اختر الباقة أولًا' });
    const planId = choice.plan_id;
    const interval = choice.interval;
    couponSeq.current += 1;
    const seq = couponSeq.current;
    setCouponBusy(true);
    const result = await adminFetch<PreviewAnswer>('/api/admin/coupons/preview', { method: 'POST', body: { code, plan_id: planId, interval } });
    if (seq !== couponSeq.current) return;
    setCouponBusy(false);
    if (!result.ok) {
      if (result.error) setCoupon({ ok: false, code, error: result.error });
      return;
    }
    const answer = result.data;
    setCoupon(answer.ok ? { ok: true, code: answer.code, planId, interval, discount: answer.discount_piasters } : { ok: false, code, error: answer.error });
    setProblems((p) => without(p, 'coupon_code'));
  }

  function clearCoupon() {
    couponSeq.current += 1;
    setCouponBusy(false);
    setCoupon(null);
    setChoice((c) => ({ ...c, coupon_input: '' }));
    setProblems((p) => without(p, 'coupon_code'));
  }

  function selectPlan(next: Plan) {
    setChoice((c) => ({ ...c, plan_id: next.id, trial_days: String(next.trial_days > 0 ? next.trial_days : 14) }));
    setProblems((p) => without(p, 'plan_id'));
  }

  function pickLogo(file: File | undefined) {
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type)) return show({ logo: 'الشعار صورة فقط: PNG أو JPEG أو WebP' });
    if (file.size > LOGO_MAX_BYTES) return show({ logo: 'حجم الشعار أكبر من 2 ميجابايت' });
    setProblems((p) => without(p, 'logo'));
    setLogo(file);
  }

  async function create() {
    // Steps can be revisited from the stepper, so every step is checked again before the request.
    for (let index = 0; index < WIZARD_STEPS.length - 1; index += 1) {
      const found = problemsOf(index);
      if (Object.keys(found).length > 0) {
        setStep(index);
        show(found);
        toast.error('أكمل بيانات هذه الخطوة أولًا');
        return;
      }
    }
    if (!plan) return;
    setBusy(true);
    const result = await adminFetch<{ vendor: Vendor; owner: { email?: string | null }; initial_password: string }>('/api/admin/tenants', {
      method: 'POST',
      body: provisionBody({ profile, choice: planChoice, themeColor, chosenEntitlements: chosen, planEntitlements: plan.entitlements, overridesReason }),
    });
    if (!result.ok) {
      setBusy(false);
      if (!result.error) return; // Signed out: adminFetch is already redirecting to the login page.
      const target = stepOfField(result.field);
      if (target !== null && result.field) {
        setStep(target);
        show({ [problemKeyOf(result.field)]: result.error });
      } else show({ form: result.error });
      toast.error('لم تُنشأ الشركة', result.error);
      return;
    }
    const { vendor, owner, initial_password } = result.data;
    const logoProblem = logo ? await uploadLogo(vendor.id, logo) : null;
    setBusy(false);
    setCreated({ vendor, start: choice.start, logoProblem });
    setIssued({ title: `بيانات دخول مالك «${vendor.company_name}»`, email: owner.email ?? profile.owner_email.trim().toLowerCase(), password: initial_password, loginPath: '/dashboard/login' });
    router.refresh();
  }

  if (created) return <Done created={created} issued={issued} onCloseCredentials={() => setIssued(null)} onRestart={onRestart} />;

  const current = WIZARD_STEPS[step];
  const meta = STEP_META[current];
  const Icon = meta.icon;
  const last = step === WIZARD_STEPS.length - 1;

  return (
    <div ref={topRef} className="scroll-mt-24">
      <Stepper step={step} reached={reached} disabled={busy} onSelect={goTo} />
      <Card className="p-5 sm:p-6">
        <div className="mb-6">
          <h2 className="text-h3 flex items-center gap-2">
            <Icon size={20} aria-hidden className="text-primary-strong" /> {meta.label}
          </h2>
          <p className="mt-1 text-small text-muted-foreground">{meta.description}</p>
        </div>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void (last ? create() : next());
          }}
        >
          {current === 'profile' && <ProfileStep profile={profile} onChange={updateProfile} problems={problems} slugCheck={slugCheck} />}
          {current === 'plan' && (
            <PlanStep
              plans={plans}
              choice={choice}
              onChoice={updateChoice}
              onSelectPlan={selectPlan}
              problems={problems}
              coupon={coupon}
              couponApplied={couponApplied}
              discount={discount}
              couponBusy={couponBusy}
              onApplyCoupon={() => void previewCoupon(choice.coupon_input)}
              onClearCoupon={clearCoupon}
            />
          )}
          {current === 'branding' && (
            <BrandingStep companyName={profile.company_name} color={themeColor} onColor={updateColor} logo={logo} logoUrl={logoUrl} onPickLogo={pickLogo} onRemoveLogo={() => setLogo(null)} problems={problems} />
          )}
          {(current === 'entitlements' || current === 'review') && !plan && (
            <Alert tone="warning" compact>
              اختر الباقة أولًا من خطوة «الباقة».
            </Alert>
          )}
          {current === 'entitlements' && plan && (
            <EntitlementsStep plan={plan} chosen={chosen} onChosen={updateChosen} deviations={deviations} reason={overridesReason} onReason={updateReason} problems={problems} />
          )}
          {current === 'review' && plan && (
            <ReviewStep
              profile={profile}
              plan={plan}
              choice={choice}
              couponApplied={couponApplied}
              discount={discount}
              themeColor={themeColor}
              logoUrl={logoUrl}
              deviations={deviations}
              reason={overridesReason}
              problems={problems}
              onEdit={goTo}
            />
          )}

          <div className="mt-8 pt-5 border-t flex items-center justify-between gap-3">
            <Button type="button" variant="outline" onClick={() => goTo(step - 1)} disabled={step === 0 || busy}>
              <ChevronRight size={16} aria-hidden /> السابق
            </Button>
            <span className="hidden sm:inline text-caption text-muted-foreground tabular-nums">
              الخطوة {step + 1} من {WIZARD_STEPS.length}
            </span>
            <Button type="submit" loading={busy}>
              {last ? (
                <>
                  <Rocket size={16} aria-hidden /> إنشاء الشركة
                </>
              ) : (
                <>
                  التالي <ChevronLeft size={16} aria-hidden />
                </>
              )}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

function Stepper({ step, reached, disabled, onSelect }: { step: number; reached: number; disabled: boolean; onSelect: (index: number) => void }) {
  return (
    <nav aria-label="خطوات إنشاء الشركة" className="mb-5">
      <ol className="grid grid-cols-5 gap-1 sm:gap-2">
        {WIZARD_STEPS.map((key, index) => {
          const isCurrent = index === step;
          return (
            <li key={key}>
              <button
                type="button"
                onClick={() => onSelect(index)}
                disabled={disabled || isCurrent || index > reached}
                aria-current={isCurrent ? 'step' : undefined}
                className="w-full flex flex-col items-center gap-1.5 rounded-sm py-1 text-center disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  className={cn(
                    'size-9 rounded-full border-2 flex items-center justify-center text-small font-bold tabular-nums transition-colors duration-150',
                    isCurrent
                      ? 'border-primary bg-primary text-primary-foreground'
                      : index < step
                        ? 'border-primary bg-primary-soft text-primary-strong'
                        : index <= reached
                          ? 'border-primary text-primary-strong'
                          : 'border-border-strong text-muted-foreground'
                  )}
                >
                  {index < step ? <Check size={16} aria-hidden /> : index + 1}
                </span>
                <span className={cn('hidden sm:block text-caption font-semibold', isCurrent ? 'text-foreground' : 'text-muted-foreground')}>{STEP_META[key].label}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-3">
        <ProgressBar value={((step + 1) / WIZARD_STEPS.length) * 100} />
      </div>
      <p className="sm:hidden mt-2 text-caption text-muted-foreground">
        الخطوة {step + 1} من {WIZARD_STEPS.length}: {STEP_META[WIZARD_STEPS[step]].label}
      </p>
    </nav>
  );
}

// ---------------- Step 1: company profile ----------------
function ProfileStep({ profile, onChange, problems, slugCheck }: { profile: WizardProfile; onChange: (next: WizardProfile) => void; problems: Problems; slugCheck: SlugCheck | null }) {
  const input = (key: keyof WizardProfile, label: string, options: { dir?: 'ltr'; type?: string; hint?: string; required?: boolean; placeholder?: string } = {}) => (
    <Field label={label} hint={options.hint} error={problems[key]} required={options.required ?? true}>
      {(a11y) => (
        <Input
          {...a11y}
          dir={options.dir}
          type={options.type ?? 'text'}
          inputMode={options.type === 'tel' ? 'tel' : undefined}
          autoComplete="off"
          placeholder={options.placeholder}
          value={profile[key]}
          onChange={(e) => onChange({ ...profile, [key]: e.target.value })}
        />
      )}
    </Field>
  );

  const slug = normalizeSlug(profile.slug);
  const check = slugCheck && slugCheck.slug === slug ? slugCheck : null;
  const liveProblem = slug.length >= 3 ? slugProblem(slug) : null;
  const slugError = problems.slug ?? liveProblem ?? (check?.state === 'taken' ? check.message ?? 'هذا الرابط مستخدم لشركة أخرى' : undefined);

  return (
    <div className="space-y-8">
      <section>
        <h3 className="text-body font-semibold mb-4">الشركة</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {input('company_name', 'اسم الشركة', { placeholder: 'مثال: شركة التوصيل السريع' })}
          <Field label="رابط صفحة التقديم" required error={slugError} hint={check ? undefined : 'حروف لاتينية صغيرة وأرقام وشرطات، مثل fast-delivery'}>
            {(a11y) => (
              <div className="space-y-2">
                <div dir="ltr" className="relative">
                  <span aria-hidden className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-body text-muted-foreground">
                    /v/
                  </span>
                  <Input
                    {...a11y}
                    dir="ltr"
                    autoComplete="off"
                    spellCheck={false}
                    className="ps-12 pe-10"
                    value={profile.slug}
                    onChange={(e) => onChange({ ...profile, slug: e.target.value.toLowerCase().replace(/\s+/g, '-') })}
                  />
                  <span aria-hidden className="absolute end-3 top-1/2 -translate-y-1/2 flex">
                    {check?.state === 'checking' && <span className="size-4 rounded-full border-2 border-muted-foreground/30 border-t-muted-foreground animate-spin" />}
                    {check?.state === 'available' && <Check size={18} className="text-success-strong" />}
                    {check?.state === 'taken' && <X size={18} className="text-danger-strong" />}
                  </span>
                </div>
                {!slugError && check && (
                  <p aria-live="polite" className={cn('text-caption', check.state === 'available' ? 'font-semibold text-success-strong' : 'text-muted-foreground')}>
                    {check.state === 'checking' ? 'جارٍ التحقق من توفر الرابط…' : check.state === 'available' ? 'الرابط متاح' : 'تعذر التحقق الآن؛ سيُعاد التحقق عند الإنشاء.'}
                  </p>
                )}
              </div>
            )}
          </Field>
          {input('email', 'بريد الشركة', { dir: 'ltr', type: 'email', hint: 'للتواصل والفواتير' })}
          {input('phone', 'موبايل الشركة', { dir: 'ltr', type: 'tel', placeholder: '01XXXXXXXXX' })}
        </div>
      </section>
      <section>
        <h3 className="text-body font-semibold">مالك الحساب</h3>
        <p className="mt-1 mb-4 text-caption text-muted-foreground">يُنشأ له حساب «مشرف كامل» بصفته مالك الشركة، ويدخل بهذا البريد إلى لوحة الشركة.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {input('owner_name', 'اسم المالك')}
          {input('owner_email', 'بريد الدخول للمالك', { dir: 'ltr', type: 'email' })}
          {input('owner_phone', 'موبايل المالك', { dir: 'ltr', type: 'tel', required: false, hint: 'اختياري؛ يُستخدم موبايل الشركة إن تُرك فارغًا' })}
        </div>
      </section>
    </div>
  );
}

// ---------------- Step 2: plan and start ----------------
interface PlanStepProps {
  plans: Plan[];
  choice: ChoiceState;
  onChoice: (next: ChoiceState) => void;
  onSelectPlan: (plan: Plan) => void;
  problems: Problems;
  coupon: CouponPreview | null;
  couponApplied: string | null;
  discount: number;
  couponBusy: boolean;
  onApplyCoupon: () => void;
  onClearCoupon: () => void;
}

function PlanStep({ plans, choice, onChoice, onSelectPlan, problems, coupon, couponApplied, discount, couponBusy, onApplyCoupon, onClearCoupon }: PlanStepProps) {
  const plan = plans.find((p) => p.id === choice.plan_id) ?? null;
  const bestSaving = Math.max(0, ...plans.map((p) => annualSavingsPercent(p)));
  const per = choice.interval === 'annual' ? 'سنة' : 'شهر';
  const list = plan ? listPriceFor(plan, choice.interval) : 0;
  const typed = normalizeCouponCode(choice.coupon_input);
  const couponError = problems.coupon_code ?? (coupon && !coupon.ok && coupon.code === typed ? coupon.error : undefined);
  const starts: { value: ChoiceState['start']; title: string; text: string }[] = [
    { value: 'trial', title: 'تجربة مجانية', text: 'تدخل الشركة بكامل مزايا الباقة، ويبدأ الدفع بعد انتهاء التجربة.' },
    { value: 'paid', title: 'اشتراك مدفوع من اليوم', text: `تبدأ أول فترة (${per}) اليوم. سجّل دفعتها من قسم الفوترة بعد الإنشاء.` },
  ];

  return (
    <div className="space-y-8">
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="text-body font-semibold">اختر الباقة</h3>
          <SegmentedControl
            ariaLabel="فترة الدفع"
            value={choice.interval}
            onChange={(interval) => onChoice({ ...choice, interval })}
            options={[
              { value: 'monthly', label: 'شهري' },
              { value: 'annual', label: bestSaving > 0 ? `سنوي · وفّر حتى ${bestSaving}%` : 'سنوي' },
            ]}
          />
        </div>
        <div role="radiogroup" aria-label="الباقة" tabIndex={-1} aria-invalid={problems.plan_id ? true : undefined} className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 focus:outline-none">
          {plans.map((p) => (
            <PlanCard key={p.id} plan={p} interval={choice.interval} selected={p.id === choice.plan_id} onSelect={() => onSelectPlan(p)} />
          ))}
        </div>
        {problems.plan_id && <FieldError className="mt-2">{problems.plan_id}</FieldError>}
      </section>

      <section>
        <h3 className="text-body font-semibold mb-3">بداية الاشتراك</h3>
        <div role="radiogroup" aria-label="بداية الاشتراك" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {starts.map((option) => (
            <label
              key={option.value}
              className={cn(
                'flex gap-3 cursor-pointer rounded-md border p-4 transition-colors duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                choice.start === option.value ? 'border-primary-border bg-primary-soft/40' : 'border-control hover:border-ring'
              )}
            >
              <input type="radio" name="start" value={option.value} checked={choice.start === option.value} onChange={() => onChoice({ ...choice, start: option.value })} className="mt-1 size-4 accent-primary" />
              <span>
                <span className="block text-small font-semibold">{option.title}</span>
                <span className="block mt-0.5 text-caption text-muted-foreground">{option.text}</span>
              </span>
            </label>
          ))}
        </div>
        {choice.start === 'trial' && (
          <Field label="مدة التجربة (أيام)" error={problems.trial_days} hint="من 1 إلى 90 يومًا" className="mt-4 max-w-xs">
            {/* lang="en": a number input on an Arabic page renders ١٤; the UI shows Western digits everywhere. */}
            {(a11y) => <Input {...a11y} type="number" lang="en" inputMode="numeric" min={1} max={90} dir="ltr" value={choice.trial_days} onChange={(e) => onChoice({ ...choice, trial_days: e.target.value })} />}
          </Field>
        )}
      </section>

      <section>
        <Field label="كوبون خصم (اختياري)" error={couponError} hint={couponApplied ? undefined : 'الخصم يُثبَّت في سعر الاشتراك.'}>
          {(a11y) => (
            <div className="flex flex-wrap items-center gap-2">
              <Input
                {...a11y}
                dir="ltr"
                autoComplete="off"
                spellCheck={false}
                placeholder="WELCOME20"
                className="max-w-[16rem] uppercase"
                value={choice.coupon_input}
                onChange={(e) => onChoice({ ...choice, coupon_input: e.target.value })}
                onKeyDown={(e) => {
                  // Enter applies the coupon instead of submitting the step.
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    onApplyCoupon();
                  }
                }}
              />
              <Button type="button" variant="outline" onClick={onApplyCoupon} loading={couponBusy} disabled={!typed || typed === couponApplied}>
                تطبيق
              </Button>
              {(couponApplied || choice.coupon_input) && (
                <Button type="button" variant="ghost" onClick={onClearCoupon}>
                  <X size={14} aria-hidden /> مسح
                </Button>
              )}
            </div>
          )}
        </Field>
        {couponApplied && typed === couponApplied && (
          <p role="status" className="mt-2 inline-flex items-center gap-1 text-caption font-semibold text-success-strong">
            <Check size={14} aria-hidden /> الكوبون <bdi dir="ltr">{couponApplied}</bdi> مطبّق: خصم {formatPiasters(discount)}
          </p>
        )}
      </section>

      {plan && (
        <section aria-label="ملخص السعر" className="rounded-md border bg-subtle p-4 space-y-2 text-small">
          <SummaryRow label={`باقة ${plan.name} (${choice.interval === 'annual' ? 'سنوي' : 'شهري'})`} value={`${formatPiasters(list)} / ${per}`} />
          {discount > 0 && <SummaryRow label="الخصم" value={formatPiasters(discount)} className="text-success-strong" />}
          <SummaryRow label="سعر الاشتراك" value={`${formatPiasters(list - discount)} / ${per}`} strong />
          <p className="pt-1 text-caption text-muted-foreground">
            {choice.start === 'trial' ? 'مجانًا خلال التجربة، ثم بهذا السعر.' : 'أول فترة تبدأ اليوم بهذا السعر.'} السعر يُثبَّت للاشتراك ولا يتغير إن تغيّر سعر الباقة لاحقًا.
          </p>
        </section>
      )}
    </div>
  );
}

function PlanCard({ plan, interval, selected, onSelect }: { plan: Plan; interval: BillingInterval; selected: boolean; onSelect: () => void }) {
  const values = planEntitlementValues(plan.entitlements);
  const saving = annualSavingsPercent(plan);
  return (
    <label
      className={cn(
        'relative block cursor-pointer rounded-md border border-control bg-card p-5 shadow-xs transition-[border-color,box-shadow] duration-150 hover:border-ring has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
        selected && 'border-primary-border ring-2 ring-ring/25 hover:border-primary-border'
      )}
    >
      <input type="radio" name="plan" value={plan.id} checked={selected} onChange={onSelect} className="sr-only" />
      {selected && (
        <span className="absolute top-4 end-4 size-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
          <Check size={14} aria-hidden />
        </span>
      )}
      <span className="block text-h3 pe-8">{plan.name}</span>
      {plan.description && <span className="block mt-1 text-caption text-muted-foreground">{plan.description}</span>}
      <span className="mt-4 flex items-baseline gap-1">
        <span className="text-h2 tabular-nums">{formatPiasters(listPriceFor(plan, interval))}</span>
        <span className="text-caption text-muted-foreground">/ {interval === 'annual' ? 'سنة' : 'شهر'}</span>
      </span>
      <span className="block mt-1 text-caption text-muted-foreground">
        {interval === 'annual' ? (
          saving > 0 ? (
            <span className="font-semibold text-success-strong">وفّر {saving}% مقارنة بالدفع الشهري</span>
          ) : (
            'دفعة واحدة عن 12 شهرًا'
          )
        ) : (
          `أو ${formatPiasters(plan.annual_price_piasters)} سنويًا`
        )}
      </span>
      <span className="block mt-1 text-caption">{plan.trial_days > 0 ? `تجربة مجانية ${plan.trial_days} يومًا` : 'بلا تجربة افتراضية'}</span>
      <span className="block mt-4 pt-4 border-t space-y-1.5">
        {ENTITLEMENTS.map((def) => {
          const value = values[def.key];
          const off = def.kind === 'feature' && value === false;
          return (
            <span key={def.key} className={cn('flex items-center gap-2 text-caption', off && 'text-muted-foreground line-through')}>
              {off ? <X size={12} aria-hidden className="shrink-0" /> : <Check size={12} aria-hidden className="shrink-0 text-success-strong" />}
              <span>{def.kind === 'limit' ? `${def.label}: ${value === null ? 'بلا حد' : String(value)}` : def.label}</span>
              {off && <span className="sr-only">غير متاح</span>}
            </span>
          );
        })}
      </span>
    </label>
  );
}

function SummaryRow({ label, value, strong, className }: { label: ReactNode; value: ReactNode; strong?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center justify-between gap-3', strong && 'text-body font-bold', className)}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

// ---------------- Step 3: branding ----------------
interface BrandingStepProps {
  companyName: string;
  color: string;
  onColor: (color: string) => void;
  logo: File | null;
  logoUrl: string | null;
  onPickLogo: (file: File | undefined) => void;
  onRemoveLogo: () => void;
  problems: Problems;
}

function BrandingStep({ companyName, color, onColor, logo, logoUrl, onPickLogo, onRemoveLogo, problems }: BrandingStepProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const valid = THEME_COLOR_PATTERN.test(color.trim());
  const preview = valid ? color.trim() : THEME_PRESETS[0];
  const name = companyName.trim() || 'اسم الشركة';
  const mark = logoUrl ? (
    // A local blob preview; next/image does not apply.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={logoUrl} alt="" className="size-10 shrink-0 rounded-sm border bg-card object-contain p-0.5" />
  ) : (
    <Avatar name={name} color={preview} />
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      <div className="space-y-8">
        <section>
          <h3 className="text-body font-semibold mb-3">الشعار (اختياري)</h3>
          <div className="flex flex-wrap items-center gap-3">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt="الشعار المختار" className="size-14 rounded-sm border bg-card object-contain p-0.5" />
            ) : (
              <Avatar name={name} color={preview} size="lg" />
            )}
            <input
              ref={fileRef}
              type="file"
              accept={LOGO_TYPES.join(',')}
              className="hidden"
              aria-invalid={problems.logo ? true : undefined}
              onChange={(e) => {
                onPickLogo(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
              <ImageUp size={14} aria-hidden /> {logo ? 'تغيير الشعار' : 'اختيار شعار'}
            </Button>
            {logo && (
              <Button type="button" size="sm" variant="ghost" onClick={onRemoveLogo}>
                <Trash2 size={14} aria-hidden /> إزالة
              </Button>
            )}
          </div>
          {problems.logo ? (
            <FieldError className="mt-2">{problems.logo}</FieldError>
          ) : (
            <p className="mt-2 text-caption text-muted-foreground">PNG أو JPEG أو WebP حتى 2 ميجابايت. يُرفع فور إنشاء الشركة.</p>
          )}
        </section>

        <section>
          <h3 className="text-body font-semibold mb-3">لون صفحة التقديم</h3>
          <div role="radiogroup" aria-label="ألوان جاهزة" className="flex flex-wrap items-center gap-2">
            {THEME_PRESETS.map((preset) => {
              const active = color.trim().toUpperCase() === preset.toUpperCase();
              return (
                <button
                  key={preset}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={preset}
                  onClick={() => onColor(preset)}
                  className={cn('size-9 rounded-sm border-2 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2', active ? 'border-foreground' : 'border-control')}
                  style={{ background: preset }}
                >
                  {active && <Check size={16} aria-hidden style={{ color: contrastText(preset) }} />}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <input
              type="color"
              aria-label="اختيار لون مخصص"
              value={preview.toLowerCase()}
              onChange={(e) => onColor(e.target.value.toUpperCase())}
              className="h-10 w-12 cursor-pointer rounded-sm border border-control bg-card p-1"
            />
            <Input aria-label="كود اللون" aria-invalid={problems.theme_color ? true : undefined} dir="ltr" value={color} onChange={(e) => onColor(e.target.value)} className="w-32 h-10" />
          </div>
          {problems.theme_color && <FieldError className="mt-2">{problems.theme_color}</FieldError>}
        </section>
      </div>

      <section aria-label="معاينة صفحة التقديم">
        <h3 className="text-body font-semibold mb-3">معاينة</h3>
        <div className="rounded-md border overflow-hidden bg-background shadow-xs" {...vendorThemeProps(preview)}>
          <div className="flex items-center gap-3 px-4 py-3 border-b bg-card">
            {mark}
            <span className="font-bold truncate">{name}</span>
          </div>
          <div className="p-6 bg-primary-soft space-y-3">
            <span className="inline-flex h-6 items-center rounded-full bg-card px-3 text-caption font-semibold text-primary-strong">مطلوب مناديب الآن</span>
            <p className="text-h3">انضم لفريق {name}</p>
            <p className="text-small text-muted-foreground">قدّم طلبك في دقائق، وتابع حالته من موبايلك.</p>
            <span className="inline-flex h-10 items-center rounded-sm bg-primary px-5 text-small font-semibold text-primary-foreground">قدّم طلبك الآن</span>
          </div>
        </div>
        <p className="mt-2 text-caption text-muted-foreground">اللون يغيّر الأزرار والتمييز فقط؛ باقي التصميم واحد لكل الشركات.</p>
      </section>
    </div>
  );
}

// ---------------- Step 4: entitlements ----------------
interface EntitlementsStepProps {
  plan: Plan;
  chosen: EntitlementValues;
  onChosen: (next: EntitlementValues) => void;
  deviations: EntitlementValues;
  reason: string;
  onReason: (reason: string) => void;
  problems: Problems;
}

function EntitlementsStep({ plan, chosen, onChosen, deviations, reason, onReason, problems }: EntitlementsStepProps) {
  const base = planEntitlementValues(plan.entitlements);
  const groups = [...new Set(ENTITLEMENTS.map((d) => d.group))];
  const count = Object.keys(deviations).length;
  const set = (key: EntitlementKey, value: EntitlementValue) => onChosen({ ...chosen, [key]: value });
  const reset = (key: EntitlementKey) => {
    const next = { ...chosen };
    delete next[key];
    onChosen(next);
  };

  return (
    <div className="space-y-5">
      <Alert tone="info" compact>
        القيم مأخوذة من باقة «{plan.name}». كل تعديل يُحفظ كتجاوز خاص بهذه الشركة ويظهر ملوّنًا، ويمكن إلغاؤه لاحقًا من صفحة مزاياها.
      </Alert>
      <div className="relative overflow-x-auto rounded-md border">
        <table className="w-full text-small min-w-[640px]">
          <thead>
            <tr className={THEAD_ROW}>
              <th className={TH}>الميزة / الحد</th>
              <th className={TH}>قيمة الباقة</th>
              <th className={TH}>لهذه الشركة</th>
            </tr>
          </thead>
          {groups.map((group) => (
            <tbody key={group}>
              <tr className="bg-muted/40">
                <td colSpan={3} className="px-4 py-2 text-caption font-bold">
                  {ENTITLEMENT_GROUP_LABELS[group]}
                </td>
              </tr>
              {ENTITLEMENTS.filter((d) => d.group === group).map((def) => {
                const planValue = base[def.key];
                const value = chosen[def.key] !== undefined ? chosen[def.key] : planValue;
                const changed = def.key in deviations;
                const tone = !changed ? '' : def.kind === 'feature' ? (value ? 'bg-success-soft/50' : 'bg-danger-soft/50') : 'bg-info-soft/50';
                return (
                  <tr key={def.key} className={cn(TR, tone)}>
                    <td className={TD}>
                      <p className="font-semibold">{def.label}</p>
                      <p className="text-caption text-muted-foreground">{def.description}</p>
                    </td>
                    <td className={cn(TD, 'whitespace-nowrap text-muted-foreground')}>{describeEntitlement(def.kind, planValue)}</td>
                    <td className={TD}>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        {def.kind === 'feature' ? (
                          <Switch checked={value === true} onCheckedChange={(on) => set(def.key, on)} label={value ? 'مفعّل' : 'معطّل'} />
                        ) : (
                          <LimitInput
                            label={def.label}
                            value={typeof value === 'number' ? value : null}
                            fallback={typeof planValue === 'number' ? planValue : 10}
                            invalid={Boolean(problems[def.key])}
                            onChange={(next) => set(def.key, next)}
                          />
                        )}
                        {changed && (
                          <button type="button" onClick={() => reset(def.key)} className="inline-flex items-center gap-1 text-caption text-primary-strong hover:underline">
                            <RotateCcw size={12} aria-hidden /> قيمة الباقة
                          </button>
                        )}
                      </div>
                      {problems[def.key] && <FieldError className="mt-1">{problems[def.key]}</FieldError>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>
      {count > 0 ? (
        <Field label={`سبب تعديل ${countLabel(count)} عن الباقة`} required error={problems.overrides_reason} hint="يُحفظ مع كل تجاوز في سجل الشركة.">
          {(a11y) => (
            <Textarea {...a11y} maxLength={REASON_MAX} value={reason} onChange={(e) => onReason(e.target.value)} className="min-h-[72px]" placeholder="مثال: اتفاق خاص على 150 مندوبًا خلال أول شهرين" />
          )}
        </Field>
      ) : (
        <p className="text-caption text-muted-foreground">لا تعديلات: الشركة تأخذ مزايا الباقة كما هي.</p>
      )}
    </div>
  );
}

function LimitInput({ label, value, fallback, invalid, onChange }: { label: string; value: number | null; fallback: number; invalid: boolean; onChange: (next: number | null) => void }) {
  return (
    <div className="flex items-center gap-2">
      <Input
        aria-label={label}
        aria-invalid={invalid || undefined}
        type="number"
        lang="en"
        inputMode="numeric"
        min={0}
        max={LIMIT_MAX}
        dir="ltr"
        className="w-28 h-9"
        disabled={value === null}
        value={value === null ? '' : String(value)}
        onChange={(e) => {
          const n = e.target.value === '' ? 0 : Math.trunc(Number(e.target.value));
          if (Number.isFinite(n)) onChange(Math.min(LIMIT_MAX, Math.max(0, n)));
        }}
      />
      <label className="inline-flex items-center gap-1.5 text-caption cursor-pointer">
        <input type="checkbox" className="size-4 accent-primary" checked={value === null} onChange={(e) => onChange(e.target.checked ? null : fallback)} /> بلا حد
      </label>
    </div>
  );
}

// ---------------- Step 5: review & create ----------------
interface ReviewStepProps {
  profile: WizardProfile;
  plan: Plan;
  choice: ChoiceState;
  couponApplied: string | null;
  discount: number;
  themeColor: string;
  logoUrl: string | null;
  deviations: EntitlementValues;
  reason: string;
  problems: Problems;
  onEdit: (step: number) => void;
}

function ReviewStep({ profile, plan, choice, couponApplied, discount, themeColor, logoUrl, deviations, reason, problems, onEdit }: ReviewStepProps) {
  const now = Date.now();
  const per = choice.interval === 'annual' ? 'سنة' : 'شهر';
  const list = listPriceFor(plan, choice.interval);
  const trialEnd = new Date(now + Number(choice.trial_days) * DAY_MS).toISOString();
  const periodEnd = addBillingInterval(new Date(now).toISOString(), choice.interval);
  const base = planEntitlementValues(plan.entitlements);
  const changed = ENTITLEMENTS.filter((d) => d.key in deviations);
  const ownerPhone = profile.owner_phone.trim() || profile.phone.trim();

  return (
    <div className="space-y-4">
      <ReviewBlock title="الشركة" onEdit={() => onEdit(0)}>
        <Facts
          rows={[
            ['الاسم', profile.company_name.trim()],
            ['رابط صفحة التقديم', <bdi key="slug" dir="ltr">/v/{normalizeSlug(profile.slug)}</bdi>],
            ['البريد', <bdi key="email" dir="ltr">{profile.email.trim()}</bdi>],
            ['الموبايل', <bdi key="phone" dir="ltr" className="tabular-nums">{profile.phone.trim()}</bdi>],
          ]}
        />
      </ReviewBlock>
      <ReviewBlock title="مالك الحساب" onEdit={() => onEdit(0)}>
        <Facts
          rows={[
            ['الاسم', profile.owner_name.trim()],
            ['بريد الدخول', <bdi key="email" dir="ltr">{profile.owner_email.trim().toLowerCase()}</bdi>],
            ['الموبايل', <bdi key="phone" dir="ltr" className="tabular-nums">{ownerPhone}</bdi>],
            ['الدور', 'مشرف كامل (المالك)'],
          ]}
        />
        <p className="mt-3 text-caption text-muted-foreground">تظهر لك كلمة مرور مؤقتة مرة واحدة بعد الإنشاء، ويُطلب من المالك تغييرها عند أول دخول.</p>
      </ReviewBlock>
      <ReviewBlock title="الباقة والاشتراك" onEdit={() => onEdit(1)}>
        <Facts
          rows={[
            ['الباقة', `${plan.name} · ${choice.interval === 'annual' ? 'سنوي' : 'شهري'}`],
            ['البداية', choice.start === 'trial' ? `تجربة مجانية ${Number(choice.trial_days)} يومًا، تنتهي ${formatDate(trialEnd)}` : `اشتراك مدفوع من اليوم حتى ${formatDate(periodEnd)}`],
            ['سعر الاشتراك', `${formatPiasters(list - discount)} / ${per}`],
            ['الكوبون', couponApplied ? <span key="coupon"><bdi dir="ltr">{couponApplied}</bdi> (خصم {formatPiasters(discount)})</span> : 'بدون'],
          ]}
        />
        {choice.start === 'paid' && (
          <Alert tone="info" compact className="mt-3">
            الإنشاء لا يسجّل دفعة. بعده سجّل الدفعة الأولى من قسم «الباقة والفوترة» في ملف الشركة.
          </Alert>
        )}
      </ReviewBlock>
      <ReviewBlock title="الهوية" onEdit={() => onEdit(2)}>
        <div className="flex flex-wrap items-center gap-4 text-small">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="الشعار المختار" className="size-12 rounded-sm border bg-card object-contain p-0.5" />
          ) : (
            <span className="text-muted-foreground">بدون شعار</span>
          )}
          <span className="inline-flex items-center gap-2">
            <span className="size-5 rounded-xs border" style={{ background: themeColor.trim() }} />
            <bdi dir="ltr">{themeColor.trim().toUpperCase()}</bdi>
          </span>
        </div>
      </ReviewBlock>
      <ReviewBlock title="المزايا" onEdit={() => onEdit(3)}>
        {changed.length === 0 ? (
          <p className="text-small">مطابقة لباقة «{plan.name}».</p>
        ) : (
          <>
            <ul className="space-y-1 text-small">
              {changed.map((def) => (
                <li key={def.key}>
                  <span className="font-semibold">{def.label}:</span> {describeEntitlement(def.kind, base[def.key])} ← {describeEntitlement(def.kind, deviations[def.key])}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-caption text-muted-foreground">السبب: {reason.trim()}</p>
          </>
        )}
      </ReviewBlock>
      {problems.form && (
        <Alert tone="danger" role="alert">
          {problems.form}
        </Alert>
      )}
    </div>
  );
}

function ReviewBlock({ title, onEdit, children }: { title: string; onEdit: () => void; children: ReactNode }) {
  return (
    <section className="rounded-md border p-4">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h3 className="text-body font-semibold">{title}</h3>
        <Button type="button" size="sm" variant="ghost" onClick={onEdit}>
          <Pencil size={14} aria-hidden /> تعديل
        </Button>
      </div>
      {children}
    </section>
  );
}

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-small">
      {rows.map(([label, value]) => (
        <div key={label} className="flex gap-2 min-w-0">
          <dt className="shrink-0 text-muted-foreground">{label}:</dt>
          <dd className="min-w-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// ---------------- Done ----------------
function Done({ created, issued, onCloseCredentials, onRestart }: { created: Created; issued: IssuedCredentials | null; onCloseCredentials: () => void; onRestart: () => void }) {
  const { vendor } = created;
  const period = created.start === 'trial' ? `الفترة التجريبية تنتهي ${formatDate(vendor.trial_ends_at)}.` : vendor.subscription_ends_at ? `الاشتراك ساري حتى ${formatDate(vendor.subscription_ends_at)}.` : '';
  return (
    <Card className="p-8 max-w-2xl mx-auto text-center">
      <div className="mb-4 flex justify-center">
        <Logo variant="stacked" size="sm" />
      </div>
      <div className="mx-auto size-14 rounded-full bg-success-soft text-success-strong flex items-center justify-center">
        <CircleCheck size={28} aria-hidden />
      </div>
      <h2 className="mt-4 text-h2">تم إنشاء «{vendor.company_name}»</h2>
      <p className="mt-2 text-small text-muted-foreground">
        {period} صفحة التقديم تعمل الآن على <bdi dir="ltr">/v/{vendor.slug}</bdi>.
      </p>
      {(created.logoProblem || created.start === 'paid') && (
        <div className="mt-5 space-y-3 text-start">
          {created.logoProblem && (
            <Alert tone="warning" compact>
              لم يُرفع الشعار: {created.logoProblem}. ارفعه من «تعديل الملف» في صفحة الشركة.
            </Alert>
          )}
          {created.start === 'paid' && (
            <Alert tone="info" compact>
              سجّل الدفعة الأولى من قسم «الباقة والفوترة» في ملف الشركة.
            </Alert>
          )}
        </div>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button asChild>
          <Link href={`/admin/tenants/${vendor.id}`}>فتح ملف الشركة</Link>
        </Button>
        <Button asChild variant="outline">
          <a href={`/v/${vendor.slug}`} target="_blank" rel="noreferrer">
            صفحة التقديم <ExternalLink size={14} aria-hidden />
          </a>
        </Button>
        <Button type="button" variant="ghost" onClick={onRestart}>
          <Plus size={16} aria-hidden /> شركة أخرى
        </Button>
      </div>
      <p className="mt-6 text-caption text-muted-foreground">كلمة مرور المالك المؤقتة تُعرض مرة واحدة. إن ضاعت، أعد تعيينها من قسم «الفريق» في ملف الشركة.</p>
      <CredentialsHandoff issued={issued} onClose={onCloseCredentials} />
    </Card>
  );
}
