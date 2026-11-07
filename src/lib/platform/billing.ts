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
