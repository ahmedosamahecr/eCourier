import type { Coupon, CouponRedemption, EntitlementOverride, Plan, PlatformAuditEvent, VendorSubscription } from '@/types';

// ============================================================
// Platform demo data (design.md §6.7): plans, subscriptions, coupons and a few audit events for the
// four seeded tenants. Prices are illustrative only. No operators are seeded (design.md D4).
// Money is integer piasters (100 = 1 EGP).
// ============================================================

const DAY = 24 * 60 * 60 * 1000;
const at = (offsetDays: number) => new Date(Date.now() + offsetDays * DAY).toISOString();

export const mockPlans: Plan[] = [
  {
    id: 'pl-basic',
    code: 'basic',
    name: 'أساسية',
    description: 'لشركة تبدأ بفريق صغير ومنطقة أو اثنتين.',
    currency: 'EGP',
    monthly_price_piasters: 49_900,
    annual_price_piasters: 499_000,
    trial_days: 14,
    entitlements: {
      max_active_couriers: 25,
      max_staff_accounts: 3,
      max_service_zones: 3,
      max_active_projects: 1,
      payroll: true,
      payroll_export: false,
      courier_portal: true,
      optional_services: false,
      landing_cms: false,
      custom_branding: false,
    },
    is_archived: false,
    sort_order: 1,
    created_at: at(-120),
    updated_at: at(-120),
  },
  {
    id: 'pl-growth',
    code: 'growth',
    name: 'نمو',
    description: 'لشركة تشغّل عدة مشاريع وتحتاج المرتبات كاملة وصفحة تقديم بهويتها.',
    currency: 'EGP',
    monthly_price_piasters: 99_900,
    annual_price_piasters: 999_000,
    trial_days: 14,
    entitlements: {
      max_active_couriers: 100,
      max_staff_accounts: 10,
      max_service_zones: 10,
      max_active_projects: 5,
      payroll: true,
      payroll_export: true,
      courier_portal: true,
      optional_services: true,
      landing_cms: true,
      custom_branding: true,
    },
    is_archived: false,
    sort_order: 2,
    created_at: at(-120),
    updated_at: at(-120),
  },
  {
    id: 'pl-pro',
    code: 'pro',
    name: 'احترافية',
    description: 'بلا حدود للمناديب والفريق والمناطق والمشاريع.',
    currency: 'EGP',
    monthly_price_piasters: 199_900,
    annual_price_piasters: 1_999_000,
    trial_days: 30,
    entitlements: {
      max_active_couriers: null,
      max_staff_accounts: null,
      max_service_zones: null,
      max_active_projects: null,
      payroll: true,
      payroll_export: true,
      courier_portal: true,
      optional_services: true,
      landing_cms: true,
      custom_branding: true,
    },
    is_archived: false,
    sort_order: 3,
    created_at: at(-120),
    updated_at: at(-120),
  },
];

export const mockCoupons: Coupon[] = [
  {
    id: 'cp-welcome20',
    code: 'WELCOME20',
    description: 'خصم ترحيبي 20% على أي باقة.',
    discount: { type: 'percent', percent: 20 },
    plan_ids: null,
    interval: null,
    starts_at: at(-60),
    ends_at: at(60),
    max_redemptions: 100,
    once_per_tenant: true,
    is_active: true,
    created_by: 'seed',
    created_at: at(-60),
    updated_at: at(-60),
  },
  {
    id: 'cp-annual500',
    code: 'ANNUAL500',
    description: '500 ج.م خصم على الاشتراك السنوي في باقتي نمو واحترافية.',
    discount: { type: 'fixed', amount_piasters: 50_000 },
    plan_ids: ['pl-growth', 'pl-pro'],
    interval: 'annual',
    starts_at: at(-30),
    ends_at: null,
    max_redemptions: 50,
    once_per_tenant: true,
    is_active: true,
    created_by: 'seed',
    created_at: at(-30),
    updated_at: at(-30),
  },
];

export const mockCouponRedemptions: CouponRedemption[] = [
  { id: 'cr-001', coupon_id: 'cp-welcome20', vendor_id: 'v-002', plan_id: 'pl-growth', billing_interval: 'monthly', discount_piasters: 19_980, redeemed_by: 'seed', redeemed_at: at(-56) },
];

// Matches each tenant's seeded status in mockData.ts: v-001 trial (ends in 5 days), v-002 active
// (period ends in 4 days), v-003 expired (3 days ago), v-004 suspended.
export const mockVendorSubscriptions: VendorSubscription[] = [
  { vendor_id: 'v-001', plan_id: 'pl-growth', billing_interval: 'monthly', list_price_piasters: 99_900, discount_piasters: 0, price_piasters: 99_900, coupon_redemption_id: null, started_at: at(-20), current_period_start: null, external_provider: null, external_subscription_id: null, updated_at: at(-20) },
  { vendor_id: 'v-002', plan_id: 'pl-growth', billing_interval: 'monthly', list_price_piasters: 99_900, discount_piasters: 19_980, price_piasters: 79_920, coupon_redemption_id: 'cr-001', started_at: at(-56), current_period_start: at(-26), external_provider: null, external_subscription_id: null, updated_at: at(-26) },
  { vendor_id: 'v-003', plan_id: 'pl-basic', billing_interval: 'monthly', list_price_piasters: 49_900, discount_piasters: 0, price_piasters: 49_900, coupon_redemption_id: null, started_at: at(-63), current_period_start: at(-33), external_provider: null, external_subscription_id: null, updated_at: at(-33) },
  { vendor_id: 'v-004', plan_id: 'pl-basic', billing_interval: 'annual', list_price_piasters: 499_000, discount_piasters: 0, price_piasters: 499_000, coupon_redemption_id: null, started_at: at(-24), current_period_start: null, external_provider: null, external_subscription_id: null, updated_at: at(-24) },
];

export const mockEntitlementOverrides: EntitlementOverride[] = [
  {
    vendor_id: 'v-001',
    key: 'max_active_couriers',
    value: 150,
    reason: 'اتفاق خاص أثناء التجربة',
    expires_at: at(5),
    created_by: 'seed',
    created_at: at(-10),
  },
];

const seedEvent = (id: string, offsetDays: number, event: Omit<PlatformAuditEvent, 'id' | 'at' | 'actor_type' | 'actor_id' | 'actor_label' | 'details'> & { details?: Record<string, unknown> }): PlatformAuditEvent => ({
  id,
  at: at(offsetDays),
  actor_type: 'system',
  actor_id: null,
  actor_label: 'النظام',
  details: {},
  ...event,
});

export const mockAuditEvents: PlatformAuditEvent[] = [
  seedEvent('ae-seed-1', -56, { action: 'coupon.redeemed', vendor_id: 'v-002', target_type: 'coupon', target_id: 'cp-welcome20', summary: 'توصيل النخبة: استخدام الكوبون WELCOME20 (خصم 199.80 ج.م)', reason: null }),
  seedEvent('ae-seed-2', -26, { action: 'payment.recorded', vendor_id: 'v-002', target_type: 'payment', target_id: 'p-001', summary: 'توصيل النخبة: دفعة 799.20 ج.م عبر فودافون كاش', reason: null }),
  seedEvent('ae-seed-3', -20, { action: 'tenant.created', vendor_id: 'v-001', target_type: 'tenant', target_id: 'v-001', summary: 'شركة جديدة: شركة التوصيل السريع (باقة نمو، تجربة)', reason: null }),
  seedEvent('ae-seed-4', -10, { action: 'tenant.entitlement_set', vendor_id: 'v-001', target_type: 'tenant', target_id: 'v-001', summary: 'شركة التوصيل السريع: المناديب المفعّلون = 150 حتى نهاية التجربة', reason: 'اتفاق خاص أثناء التجربة' }),
  seedEvent('ae-seed-5', -9, { action: 'tenant.suspended', vendor_id: 'v-004', target_type: 'tenant', target_id: 'v-004', summary: 'سريع لاين: تجريبي ← موقوف', reason: 'طلب المالك إيقاف الحساب مؤقتًا' }),
  seedEvent('ae-seed-6', -2, { action: 'payment.failed', vendor_id: 'v-003', target_type: 'payment', target_id: 'p-004', summary: 'مندوبين مصر: تعذر تحصيل 499.00 ج.م', reason: 'رصيد المحفظة غير كافٍ' }),
];
