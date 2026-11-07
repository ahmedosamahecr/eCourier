/**
 * Coupon rules (design.md §6.4, D10). Pure: no imports, no clock, integer piasters only.
 */

export type BillingInterval = 'monthly' | 'annual';

export type CouponDiscount = { type: 'percent'; percent: number } | { type: 'fixed'; amount_piasters: number };

/** The coupon fields the rules read (structurally compatible with Coupon in src/types). */
export interface CouponFacts {
  discount: CouponDiscount;
  plan_ids: string[] | null;
  interval: BillingInterval | null;
  starts_at: string;
  ends_at: string | null;
  max_redemptions: number | null;
  once_per_tenant: boolean;
  is_active: boolean;
}

export const COUPON_CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{2,23}$/;

/** Codes are typed loosely (spaces, lowercase) and stored uppercase. */
export function normalizeCouponCode(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

export type CouponProblem = 'inactive' | 'not_started' | 'ended' | 'plan' | 'interval' | 'exhausted' | 'already_used';

export const COUPON_PROBLEM_MESSAGES: Record<CouponProblem, string> = {
  inactive: 'هذا الكوبون موقوف',
  not_started: 'هذا الكوبون لم يبدأ بعد',
  ended: 'انتهت صلاحية هذا الكوبون',
  plan: 'هذا الكوبون لا يسري على هذه الباقة',
  interval: 'هذا الكوبون لا يسري على فترة الدفع هذه',
  exhausted: 'استُخدم هذا الكوبون الحد الأقصى من المرات',
  already_used: 'استخدمت هذه الشركة هذا الكوبون من قبل',
};

export interface CouponContext {
  planId: string;
  interval: BillingInterval;
  vendorId: string;
  now: number;
  /** Every redemption of this coupon so far. */
  redemptions: readonly { vendor_id: string }[];
}

/** The first reason the coupon cannot apply, in a fixed order, or null when it can. */
export function couponProblem(coupon: CouponFacts, ctx: CouponContext): CouponProblem | null {
  if (!coupon.is_active) return 'inactive';
  if (Date.parse(coupon.starts_at) > ctx.now) return 'not_started';
  if (coupon.ends_at && Date.parse(coupon.ends_at) <= ctx.now) return 'ended';
  if (coupon.plan_ids && !coupon.plan_ids.includes(ctx.planId)) return 'plan';
  if (coupon.interval && coupon.interval !== ctx.interval) return 'interval';
  if (coupon.max_redemptions !== null && ctx.redemptions.length >= coupon.max_redemptions) return 'exhausted';
  if (coupon.once_per_tenant && ctx.redemptions.some((r) => r.vendor_id === ctx.vendorId)) return 'already_used';
  return null;
}

/** Discount in piasters for one period's list price: percent floors, fixed is capped at the price. */
export function discountFor(discount: CouponDiscount, listPricePiasters: number): number {
  const list = Math.max(0, Math.trunc(listPricePiasters));
  if (discount.type === 'percent') return Math.floor((list * discount.percent) / 100);
  return Math.min(Math.max(0, Math.trunc(discount.amount_piasters)), list);
}

export type CouponState = 'active' | 'inactive' | 'not_started' | 'ended' | 'exhausted';

export const COUPON_STATE_LABELS: Record<CouponState, string> = {
  active: 'فعّال',
  inactive: 'موقوف',
  not_started: 'لم يبدأ',
  ended: 'منتهٍ',
  exhausted: 'مستنفد',
};

/** The state shown in the coupons table, derived from the fields and the live redemption count. */
export function couponState(coupon: CouponFacts, redemptionCount: number, now: number): CouponState {
  if (!coupon.is_active) return 'inactive';
  if (Date.parse(coupon.starts_at) > now) return 'not_started';
  if (coupon.ends_at && Date.parse(coupon.ends_at) <= now) return 'ended';
  if (coupon.max_redemptions !== null && redemptionCount >= coupon.max_redemptions) return 'exhausted';
  return 'active';
}
