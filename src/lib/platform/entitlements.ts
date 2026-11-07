/**
 * Plan entitlements (design.md §6.2, D6, D7). The catalogue is code because every key needs
 * enforcement code somewhere; the values are data: per plan in `plans.entitlements`, per tenant in
 * overrides. Pure: no imports, no clock (callers pass `now` in milliseconds).
 *
 * `resolveEntitlements` is the single resolution rule, used by the admin screens now and by the
 * follow-up task that enforces entitlements in /dashboard (through getTenantEntitlements).
 */

export const ENTITLEMENT_KEYS = [
  'max_active_couriers',
  'max_staff_accounts',
  'max_service_zones',
  'max_active_projects',
  'payroll',
  'payroll_export',
  'courier_portal',
  'optional_services',
  'landing_cms',
  'custom_branding',
] as const;

export type EntitlementKey = (typeof ENTITLEMENT_KEYS)[number];
export type EntitlementKind = 'feature' | 'limit';
/** Feature: boolean. Limit: integer ≥ 0, or null = unlimited. */
export type EntitlementValue = boolean | number | null;
export type EntitlementValues = Partial<Record<EntitlementKey, EntitlementValue>>;

export interface EntitlementDefinition {
  key: EntitlementKey;
  kind: EntitlementKind;
  group: 'operations' | 'payroll' | 'team' | 'branding';
  /** Arabic, for the UI. */
  label: string;
  description: string;
  /** Always permissive (true or null), so adding a key never takes anything away from a tenant. */
  default: EntitlementValue;
  /** Where the follow-up task enforces it. Documentation only. */
  enforcedAt: string;
}

export const LIMIT_MAX = 1_000_000;

export const ENTITLEMENTS: readonly EntitlementDefinition[] = [
  { key: 'max_active_couriers', kind: 'limit', group: 'operations', label: 'المناديب المفعّلون', description: 'أقصى عدد من المناديب بحالة «مفعّل» في الوقت نفسه.', default: null, enforcedAt: 'PATCH /api/applicants/[id]/status → activated' },
  { key: 'max_staff_accounts', kind: 'limit', group: 'team', label: 'أعضاء الفريق', description: 'أقصى عدد من أعضاء فريق الشركة النشطين، والمالك منهم.', default: null, enforcedAt: 'POST /api/supervisors, reactivation' },
  { key: 'max_service_zones', kind: 'limit', group: 'operations', label: 'مناطق الخدمة', description: 'أقصى عدد من مناطق الخدمة.', default: null, enforcedAt: 'POST /api/zones' },
  { key: 'max_active_projects', kind: 'limit', group: 'operations', label: 'المشاريع النشطة', description: 'أقصى عدد من مشاريع العملاء غير المؤرشفة.', default: null, enforcedAt: 'POST /api/projects, unarchive' },
  { key: 'payroll', kind: 'feature', group: 'payroll', label: 'المرتبات الأسبوعية', description: 'إدخال التقفيلات الأسبوعية ونشرها وتسجيل دفعها.', default: true, enforcedAt: '/dashboard/payroll, /api/payroll/*' },
  { key: 'payroll_export', kind: 'feature', group: 'payroll', label: 'كشف الدفع CSV', description: 'تصدير كشف دفع الأسبوع لملف CSV.', default: true, enforcedAt: '/api/payroll/weeks/[w]/payout-sheet' },
  { key: 'courier_portal', kind: 'feature', group: 'operations', label: 'بورتال المندوب', description: 'دخول المناديب لرؤية تقفيلاتهم وخدماتهم.', default: true, enforcedAt: '/v/[slug]/portal, portal-account' },
  { key: 'optional_services', kind: 'feature', group: 'payroll', label: 'الخدمات الاختيارية', description: 'خدمات يشترك فيها المندوب وتُخصم من مرتبه.', default: true, enforcedAt: '/api/services*, portal subscriptions' },
  { key: 'landing_cms', kind: 'feature', group: 'branding', label: 'تحرير صفحة التقديم', description: 'تعديل نصوص صفحة التقديم وأقسامها وترتيبها.', default: true, enforcedAt: 'settings content tab (vendor-cms A5)' },
  { key: 'custom_branding', kind: 'feature', group: 'branding', label: 'شعار الشركة', description: 'رفع شعار يظهر على صفحة التقديم واللوحة.', default: true, enforcedAt: 'logo route (vendor-cms A3)' },
];

export const ENTITLEMENT_GROUP_LABELS: Record<EntitlementDefinition['group'], string> = {
  operations: 'التشغيل',
  payroll: 'المرتبات',
  team: 'الفريق',
  branding: 'الهوية',
};

const BY_KEY = new Map<string, EntitlementDefinition>(ENTITLEMENTS.map((d) => [d.key, d]));

export function isEntitlementKey(value: unknown): value is EntitlementKey {
  return typeof value === 'string' && BY_KEY.has(value);
}

export function entitlementDefinition(key: EntitlementKey): EntitlementDefinition {
  return BY_KEY.get(key) as EntitlementDefinition;
}

/** Does this value fit the key's kind? */
export function isValidEntitlementValue(key: EntitlementKey, value: unknown): value is EntitlementValue {
  const def = entitlementDefinition(key);
  if (def.kind === 'feature') return typeof value === 'boolean';
  return value === null || (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= LIMIT_MAX);
}

export interface EntitlementOverride {
  vendor_id: string;
  key: EntitlementKey;
  value: EntitlementValue;
  reason: string;
  /** ISO time after which the override no longer applies; null = until removed. */
  expires_at: string | null;
  /** Operator id. */
  created_by: string;
  created_at: string;
}

export type EntitlementSource = 'override' | 'plan' | 'default';

export interface ResolvedEntitlement {
  key: EntitlementKey;
  kind: EntitlementKind;
  /** The effective value. */
  value: EntitlementValue;
  source: EntitlementSource;
  /** The plan's value when it has a valid one for this key. */
  plan_value: EntitlementValue | undefined;
  /** The override in force, or null (expired and invalid overrides are ignored). */
  override: EntitlementOverride | null;
}

export function isOverrideActive(override: Pick<EntitlementOverride, 'expires_at'>, now: number): boolean {
  return override.expires_at === null || Date.parse(override.expires_at) > now;
}

/** Override in force → plan value → catalogue default. Stored data with unknown keys or wrong types is ignored. */
export function resolveEntitlements(planValues: EntitlementValues | null | undefined, overrides: readonly EntitlementOverride[], now: number): ResolvedEntitlement[] {
  return ENTITLEMENTS.map((def) => {
    const raw = planValues ? (planValues as Record<string, unknown>)[def.key] : undefined;
    const plan_value = raw !== undefined && isValidEntitlementValue(def.key, raw) ? raw : undefined;
    const override = overrides.find((o) => o.key === def.key && isOverrideActive(o, now) && isValidEntitlementValue(def.key, o.value)) ?? null;
    if (override) return { key: def.key, kind: def.kind, value: override.value, source: 'override', plan_value, override };
    if (plan_value !== undefined) return { key: def.key, kind: def.kind, value: plan_value, source: 'plan', plan_value, override: null };
    return { key: def.key, kind: def.kind, value: def.default, source: 'default', plan_value, override: null };
  });
}

export interface EntitlementChecker {
  /** Features: is it on? (A limit counts as available unless it is 0.) */
  has(key: EntitlementKey): boolean;
  /** Limits: the maximum, or null when unlimited. */
  limit(key: EntitlementKey): number | null;
  /** Limits: may one more be added when `currentCount` already exist? */
  allows(key: EntitlementKey, currentCount: number): boolean;
}

export function entitlementChecker(resolved: readonly ResolvedEntitlement[]): EntitlementChecker {
  const value = (key: EntitlementKey) => resolved.find((r) => r.key === key)?.value ?? entitlementDefinition(key).default;
  return {
    has: (key) => {
      const v = value(key);
      return typeof v === 'boolean' ? v : v === null || v > 0;
    },
    limit: (key) => {
      const v = value(key);
      return typeof v === 'number' ? v : null;
    },
    allows: (key, currentCount) => {
      const v = value(key);
      if (typeof v === 'boolean') return v;
      return v === null || currentCount < v;
    },
  };
}

export type EntitlementRead<T> = { ok: true; value: T } | { ok: false; error: { field: string; message: string } };

/** One value from an editor or API body, checked against the key's kind. */
export function parseOverrideValue(key: EntitlementKey, input: unknown): EntitlementRead<EntitlementValue> {
  if (isValidEntitlementValue(key, input)) return { ok: true, value: input };
  const def = entitlementDefinition(key);
  return {
    ok: false,
    error: { field: `entitlements.${key}`, message: def.kind === 'feature' ? 'اختر مفعّل أو غير مفعّل' : `اكتب رقمًا صحيحًا من 0 إلى ${LIMIT_MAX}، أو اختر «بلا حد»` },
  };
}

/** A plan's full value map from the plan editor: known keys only, each of the right kind. */
export function parseEntitlementValues(input: unknown): EntitlementRead<EntitlementValues> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, error: { field: 'entitlements', message: 'قيم المزايا غير صالحة' } };
  }
  const values: EntitlementValues = {};
  for (const [key, raw] of Object.entries(input as Record<string, unknown>)) {
    if (!isEntitlementKey(key)) return { ok: false, error: { field: `entitlements.${key}`, message: 'ميزة غير معروفة' } };
    const read = parseOverrideValue(key, raw);
    if (!read.ok) return read;
    values[key] = read.value;
  }
  return { ok: true, value: values };
}
