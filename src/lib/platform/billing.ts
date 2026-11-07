/**
 * Subscription lifecycle rules (design.md §8). Pure: no imports, no clock (callers pass `now` in
 * milliseconds), integer piasters only. Status, trial end and period end live on the vendor record
 * (design.md D1); this module only reads and derives them.
 */

export type SubscriptionStatus = 'trial' | 'active' | 'expired' | 'suspended';

/** The vendor fields the lifecycle reads. */
export interface StatusFacts {
  subscription_status: SubscriptionStatus;
  trial_ends_at: string;
  subscription_ends_at?: string | null;
}

export interface EffectiveStatus {
  status: SubscriptionStatus;
  /** Stored as trial/active but its end has passed: shown as expired, persisted only by an operator (D11). */
  stale: boolean;
}

const time = (iso: string | null | undefined): number => (iso ? Date.parse(iso) : Number.NaN);

export function effectiveStatus(facts: StatusFacts, now: number): EffectiveStatus {
  const { subscription_status: stored } = facts;
  if (stored === 'trial' && !(time(facts.trial_ends_at) > now)) return { status: 'expired', stale: true };
  if (stored === 'active' && facts.subscription_ends_at && !(time(facts.subscription_ends_at) > now)) {
    return { status: 'expired', stale: true };
  }
  return { status: stored, stale: false };
}

/** The status a suspended tenant returns to, derived from its dates (never stored before suspension). */
export function statusAfterReactivate(facts: StatusFacts, now: number): Exclude<SubscriptionStatus, 'suspended'> {
  if (time(facts.subscription_ends_at) > now) return 'active';
  if (!facts.subscription_ends_at && time(facts.trial_ends_at) > now) return 'trial';
  return 'expired';
}

export type TenantStatusAction = 'suspend' | 'reactivate' | 'mark_expired';

export const TENANT_STATUS_ACTIONS: readonly TenantStatusAction[] = ['suspend', 'reactivate', 'mark_expired'];

export function isTenantStatusAction(value: unknown): value is TenantStatusAction {
  return typeof value === 'string' && (TENANT_STATUS_ACTIONS as readonly string[]).includes(value);
}

/** Why the action cannot run now (Arabic, for the operator), or null when it can. */
export function statusActionProblem(action: TenantStatusAction, facts: StatusFacts, now: number): string | null {
  const stored = facts.subscription_status;
  switch (action) {
    case 'suspend':
      return stored === 'suspended' ? 'الشركة موقوفة بالفعل' : null;
    case 'reactivate':
      return stored === 'suspended' ? null : 'الشركة ليست موقوفة';
    case 'mark_expired': {
      if (stored === 'expired') return 'الاشتراك منتهٍ بالفعل';
      if (stored === 'suspended') return 'الشركة موقوفة؛ أعد تفعيلها أولًا';
      return effectiveStatus(facts, now).stale ? null : 'لم تنتهِ فترة هذا الاشتراك بعد';
    }
  }
}

/** The status the action leads to (call after statusActionProblem returned null). */
export function statusAfterAction(action: TenantStatusAction, facts: StatusFacts, now: number): SubscriptionStatus {
  if (action === 'suspend') return 'suspended';
  if (action === 'mark_expired') return 'expired';
  return statusAfterReactivate(facts, now);
}

// ---------------- Dates ----------------
export type BillingInterval = 'monthly' | 'annual';

const DAY_MS = 24 * 60 * 60 * 1000;

export function addDays(iso: string, days: number): string {
  return new Date(Date.parse(iso) + days * DAY_MS).toISOString();
}

/** Calendar months in UTC, clamped to the end of the target month (31 Jan + 1 month = 28/29 Feb). */
export function addBillingInterval(iso: string, interval: BillingInterval): string {
  const d = new Date(iso);
  const months = interval === 'monthly' ? 1 : 12;
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = Math.min(d.getUTCDate(), lastDay);
  return new Date(Date.UTC(year, month, day, d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds())).toISOString();
}

/** Whole days from now until the ISO time (negative when past); null without a date. */
export function daysLeft(iso: string | null | undefined, now: number): number | null {
  if (!iso) return null;
  return Math.ceil((Date.parse(iso) - now) / DAY_MS);
}

/** The end that matters for a tenant right now: the trial end while on trial, else the paid period end. */
export function currentEndOf(facts: StatusFacts): string | null {
  return facts.subscription_status === 'trial' ? facts.trial_ends_at : facts.subscription_ends_at ?? null;
}

// ---------------- Prices (integer piasters) ----------------
export interface PlanPrices {
  monthly_price_piasters: number;
  annual_price_piasters: number;
}

export function listPriceFor(plan: PlanPrices, interval: BillingInterval): number {
  return interval === 'monthly' ? plan.monthly_price_piasters : plan.annual_price_piasters;
}

/** How much cheaper annual is than 12 monthly payments, in whole percent (floored, never below 0). */
export function annualSavingsPercent(plan: PlanPrices): number {
  const yearOfMonths = plan.monthly_price_piasters * 12;
  if (yearOfMonths <= 0) return 0;
  return Math.max(0, Math.floor(((yearOfMonths - plan.annual_price_piasters) * 100) / yearOfMonths));
}

export interface SubscriptionPrice {
  billing_interval: BillingInterval;
  price_piasters: number;
}

/** Monthly recurring revenue equivalent of one subscription, rounded to the piaster. */
export function mrrPiasters(sub: SubscriptionPrice): number {
  return sub.billing_interval === 'monthly' ? sub.price_piasters : Math.round(sub.price_piasters / 12);
}

/** What one period costs the tenant (the default amount when recording a payment). */
export function expectedPaymentPiasters(sub: SubscriptionPrice): number {
  return sub.price_piasters;
}

// ---------------- Subscription actions (tasks.md P8) ----------------
export type SubscriptionAction = 'extend_trial' | 'end_trial' | 'change_plan' | 'adjust_period';

export interface SubscriptionFacts extends StatusFacts {
  /** True once any period was paid (a completed payment, or a paid period start on the subscription). */
  paid_before: boolean;
}

export function subscriptionActionProblem(action: SubscriptionAction, facts: SubscriptionFacts): string | null {
  const stored = facts.subscription_status;
  switch (action) {
    case 'extend_trial':
      if (stored === 'trial') return null;
      if (stored === 'expired' && !facts.paid_before) return null;
      return 'التمديد للفترات التجريبية فقط';
    case 'end_trial':
      return stored === 'trial' ? null : 'الشركة ليست في فترة تجريبية';
    case 'change_plan':
      return stored === 'suspended' ? 'الشركة موقوفة؛ أعد تفعيلها أولًا' : null;
    case 'adjust_period':
      return stored === 'active' || stored === 'expired' ? null : 'تعديل الفترة للاشتراكات المدفوعة فقط';
  }
}

/** New trial end after extending by `days` from the later of now and the current trial end. */
export function extendedTrialEnd(facts: StatusFacts, days: number, now: number): string {
  const from = Math.max(now, Date.parse(facts.trial_ends_at) || now);
  return addDays(new Date(from).toISOString(), days);
}

/** New period end after a payment that extends by one interval from the later of now and the current end. */
export function extendedPeriodEnd(facts: StatusFacts, interval: BillingInterval, now: number): string {
  const current = facts.subscription_ends_at ? Date.parse(facts.subscription_ends_at) : Number.NaN;
  const from = Number.isFinite(current) && current > now ? current : now;
  return addBillingInterval(new Date(from).toISOString(), interval);
}
