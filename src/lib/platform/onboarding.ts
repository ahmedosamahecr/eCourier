/**
 * Pure rules behind the onboarding wizard (screens.md §4): per-step checks, the entitlement
 * deviations from the chosen plan, and the body POST /api/admin/tenants receives. Imports only other
 * pure platform modules, so it runs in the browser and under node --test alike.
 *
 * The server (provisionTenant in tenants.ts) re-validates everything and stays the authority; these
 * checks only spare the operator a round trip and point at the step to fix.
 */
import { ENTITLEMENTS, resolveEntitlements, type EntitlementKey, type EntitlementValue, type EntitlementValues } from './entitlements.ts';
import { normalizeCouponCode, type BillingInterval } from './coupons.ts';
import { REASON_MIN, THEME_COLOR_PATTERN, companyNameProblem, normalizeSlug, operatorEmailProblem, operatorNameProblem, slugProblem } from './rules.ts';

export const WIZARD_STEPS = ['profile', 'plan', 'branding', 'entitlements', 'review'] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];

/** Field → problem message (Arabic, for the UI). Empty when the step is complete. */
export type Problems = Record<string, string>;

export interface WizardProfile {
  company_name: string;
  slug: string;
  email: string;
  phone: string;
  owner_name: string;
  owner_email: string;
  /** Optional: the server falls back to the company phone. */
  owner_phone: string;
}

export const EMPTY_PROFILE: WizardProfile = { company_name: '', slug: '', email: '', phone: '', owner_name: '', owner_email: '', owner_phone: '' };

/**
 * Step 1. `isPhone` is the Egyptian mobile rule (isEgyptianPhone in src/lib/utils.ts), passed in
 * because that module is not loadable by node --test. Slug availability is checked separately.
 */
export function profileProblems(profile: WizardProfile, isPhone: (raw: string) => boolean): Problems {
  const problems: Problems = {};
  const put = (key: keyof WizardProfile, problem: string | null) => {
    if (problem) problems[key] = problem;
  };
  put('company_name', companyNameProblem(profile.company_name));
  put('slug', slugProblem(profile.slug));
  put('email', operatorEmailProblem(profile.email));
  put('phone', isPhone(profile.phone) ? null : 'رقم موبايل مصري غير صحيح');
  put('owner_name', operatorNameProblem(profile.owner_name));
  put('owner_email', operatorEmailProblem(profile.owner_email));
  put('owner_phone', !profile.owner_phone.trim() || isPhone(profile.owner_phone) ? null : 'رقم موبايل المالك غير صحيح');
  return problems;
}

export interface WizardPlanChoice {
  plan_id: string | null;
  interval: BillingInterval;
  start: 'trial' | 'paid';
  /** As typed; validated only for a trial start. */
  trial_days: string;
  /** What the operator typed in the coupon box. */
  coupon_input: string;
  /** The code the preview accepted for this exact plan and interval, or null. */
  coupon_applied: string | null;
}

export const TRIAL_DAYS_MIN = 1;
export const TRIAL_DAYS_MAX = 90;

/** Step 2. A typed coupon must have been previewed (accepted) for the current plan and interval. */
export function planProblems(choice: WizardPlanChoice): Problems {
  const problems: Problems = {};
  if (!choice.plan_id) problems.plan_id = 'اختر باقة';
  if (choice.start === 'trial') {
    const days = Number(choice.trial_days.trim());
    if (!/^\d+$/.test(choice.trial_days.trim()) || days < TRIAL_DAYS_MIN || days > TRIAL_DAYS_MAX) problems.trial_days = 'أيام التجربة من 1 إلى 90';
  }
  const typed = normalizeCouponCode(choice.coupon_input);
  if (typed && typed !== choice.coupon_applied) problems.coupon_code = 'اضغط «تطبيق» للتحقق من الكوبون، أو امسحه';
  return problems;
}

/** Step 3. The logo is optional and checked when picked. */
export function brandingProblems(themeColor: string): Problems {
  return THEME_COLOR_PATTERN.test(themeColor.trim()) ? {} : { theme_color: 'اكتب كود اللون بالشكل #FF5A1F' };
}

/** The plan's value for every catalogue key; a key the plan leaves unset takes the permissive default. */
export function planEntitlementValues(planValues: EntitlementValues | null | undefined): Record<EntitlementKey, EntitlementValue> {
  return Object.fromEntries(resolveEntitlements(planValues, [], 0).map((r) => [r.key, r.value])) as Record<EntitlementKey, EntitlementValue>;
}

/** Only the keys whose chosen value differs from the plan: these become the tenant's overrides. */
export function entitlementDeviations(planValues: EntitlementValues | null | undefined, chosen: EntitlementValues): EntitlementValues {
  const base = planEntitlementValues(planValues);
  const deviations: EntitlementValues = {};
  for (const def of ENTITLEMENTS) {
    const value = chosen[def.key];
    if (value !== undefined && value !== base[def.key]) deviations[def.key] = value;
  }
  return deviations;
}

/** Step 4. Deviating from the plan needs a reason, stored with every override. */
export function entitlementProblems(deviations: EntitlementValues, reason: string): Problems {
  if (Object.keys(deviations).length === 0 || reason.trim().length >= REASON_MIN) return {};
  return { overrides_reason: 'اكتب سبب تعديل المزايا عن الباقة (5 أحرف على الأقل)' };
}

const FIELD_STEPS: Record<string, WizardStep> = {
  company_name: 'profile',
  slug: 'profile',
  email: 'profile',
  phone: 'profile',
  owner_name: 'profile',
  owner_email: 'profile',
  owner_phone: 'profile',
  plan_id: 'plan',
  interval: 'plan',
  start: 'plan',
  trial_days: 'plan',
  coupon_code: 'plan',
  theme_color: 'branding',
  overrides_reason: 'entitlements',
};

/** The step index that owns a field the server refused (`overrides.<key>` included), or null. */
export function stepOfField(field: string | undefined): number | null {
  if (!field) return null;
  const step = field.startsWith('overrides.') ? 'entitlements' : FIELD_STEPS[field];
  return step ? WIZARD_STEPS.indexOf(step) : null;
}

/** The problem key a refused field shows under: `overrides.<key>` shows on that entitlement's row. */
export function problemKeyOf(field: string): string {
  return field.startsWith('overrides.') ? field.slice('overrides.'.length) : field;
}

export interface ProvisionDraft {
  profile: WizardProfile;
  choice: WizardPlanChoice;
  themeColor: string;
  chosenEntitlements: EntitlementValues;
  planEntitlements: EntitlementValues | null | undefined;
  overridesReason: string;
}

/** The JSON body for POST /api/admin/tenants (see ProvisionInput in tenants.ts). */
export function provisionBody(draft: ProvisionDraft): Record<string, unknown> {
  const { profile, choice } = draft;
  const overrides = entitlementDeviations(draft.planEntitlements, draft.chosenEntitlements);
  const hasOverrides = Object.keys(overrides).length > 0;
  return {
    company_name: profile.company_name.trim(),
    slug: normalizeSlug(profile.slug),
    email: profile.email.trim(),
    phone: profile.phone.trim(),
    owner_name: profile.owner_name.trim(),
    owner_email: profile.owner_email.trim(),
    owner_phone: profile.owner_phone.trim(),
    plan_id: choice.plan_id,
    interval: choice.interval,
    start: choice.start,
    // A paid start has no trial; leaving it out keeps the server from reading a stale value.
    ...(choice.start === 'trial' ? { trial_days: Number(choice.trial_days.trim()) } : {}),
    coupon_code: choice.coupon_applied,
    theme_color: draft.themeColor.trim().toUpperCase(),
    overrides,
    overrides_reason: hasOverrides ? draft.overridesReason.trim() : null,
  };
}
