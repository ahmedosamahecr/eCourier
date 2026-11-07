/**
 * Read-side helpers for the console lists (design.md §5.3, §7.1, §7.2, §7.10). Pure: imports only
 * sibling pure modules, no clock (callers pass `now`). List state comes from URL search params.
 */
import { currentEndOf, daysLeft, effectiveStatus, mrrPiasters, type BillingInterval, type SubscriptionStatus } from './billing.ts';

type Params = Record<string, string | string[] | undefined>;
const one = (params: Params, key: string): string => {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value) ?? '';
};

export const PAGE_SIZE = 50;
const DAY_MS = 24 * 60 * 60 * 1000;

// ---------------- Tenants ----------------
export interface TenantSource {
  vendor: {
    id: string;
    company_name: string;
    slug: string;
    email: string;
    owner_name: string;
    phone: string;
    theme_color: string;
    logo_url?: string | null;
    created_at: string;
    subscription_status: SubscriptionStatus;
    trial_ends_at: string;
    subscription_ends_at?: string | null;
  };
  subscription: { plan_id: string; billing_interval: BillingInterval; price_piasters: number } | null;
  planName: string | null;
  activeCouriers: number;
  applicants30d: number;
}

export interface TenantRow {
  id: string;
  company_name: string;
  slug: string;
  email: string;
  owner_name: string;
  phone: string;
  theme_color: string;
  logo_url: string | null;
  created_at: string;
  stored_status: SubscriptionStatus;
  /** Effective status (a passed trial or period shows as expired). */
  status: SubscriptionStatus;
  /** Stored status not updated after its end passed. */
  stale: boolean;
  trial_ends_at: string;
  /** The end that matters now: trial end on trial, else the paid period end. */
  ends_at: string | null;
  days_left: number | null;
  plan_id: string | null;
  plan_name: string | null;
  interval: BillingInterval | null;
  price_piasters: number;
  /** Counts only when the effective status is active. */
  mrr_piasters: number;
  active_couriers: number;
  applicants_30d: number;
}

export function buildTenantRow(source: TenantSource, now: number): TenantRow {
  const { vendor, subscription } = source;
  const effective = effectiveStatus(vendor, now);
  const ends = currentEndOf(vendor);
  return {
    id: vendor.id,
    company_name: vendor.company_name,
    slug: vendor.slug,
    email: vendor.email,
    owner_name: vendor.owner_name,
    phone: vendor.phone,
    theme_color: vendor.theme_color,
    logo_url: vendor.logo_url ?? null,
    created_at: vendor.created_at,
    stored_status: vendor.subscription_status,
    status: effective.status,
    stale: effective.stale,
    trial_ends_at: vendor.trial_ends_at,
    ends_at: ends,
    days_left: daysLeft(ends, now),
    plan_id: subscription?.plan_id ?? null,
    plan_name: source.planName,
    interval: subscription?.billing_interval ?? null,
    price_piasters: subscription?.price_piasters ?? 0,
    mrr_piasters: subscription && effective.status === 'active' ? mrrPiasters(subscription) : 0,
    active_couriers: source.activeCouriers,
    applicants_30d: source.applicants30d,
  };
}

/** Applicants created in the 30 days before `now`, and couriers currently activated, per tenant. */
export function applicantCounts(applicants: readonly { vendor_id: string; status: string; created_at: string }[], now: number) {
  const counts = new Map<string, { activeCouriers: number; applicants30d: number }>();
  for (const a of applicants) {
    const entry = counts.get(a.vendor_id) ?? { activeCouriers: 0, applicants30d: 0 };
    if (a.status === 'activated') entry.activeCouriers += 1;
    if (now - Date.parse(a.created_at) <= 30 * DAY_MS) entry.applicants30d += 1;
    counts.set(a.vendor_id, entry);
  }
  return counts;
}

export type StatusFilter = SubscriptionStatus | 'all';
export type TenantSort = 'signup' | 'trial_end' | 'mrr' | 'name';
export type SortDir = 'asc' | 'desc';

export interface TenantQuery {
  q: string;
  status: StatusFilter;
  plan: string;
  sort: TenantSort;
  dir: SortDir;
  page: number;
}

const STATUSES: readonly StatusFilter[] = ['all', 'trial', 'active', 'expired', 'suspended'];
const SORTS: readonly TenantSort[] = ['signup', 'trial_end', 'mrr', 'name'];

/** Invalid or missing values fall back to defaults (newest signups first). */
export function readTenantQuery(params: Params): TenantQuery {
  const status = one(params, 'status') as StatusFilter;
  const sort = one(params, 'sort') as TenantSort;
  const dir = one(params, 'dir');
  const page = Number(one(params, 'page'));
  return {
    q: one(params, 'q').trim().slice(0, 80),
    status: STATUSES.includes(status) ? status : 'all',
    plan: one(params, 'plan') || 'all',
    sort: SORTS.includes(sort) ? sort : 'signup',
    dir: dir === 'asc' || dir === 'desc' ? dir : SORTS.includes(sort) && sort === 'trial_end' ? 'asc' : 'desc',
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

export interface Paged<T> {
  rows: T[];
  total: number;
  page: number;
  pages: number;
}

function paginate<T>(rows: T[], page: number): Paged<T> {
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  return { rows: rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE), total: rows.length, page: current, pages };
}

const text = (value: string | null | undefined) => (value ?? '').toLowerCase();

export function queryTenants(rows: readonly TenantRow[], query: TenantQuery): Paged<TenantRow> & { counts: Record<StatusFilter, number> } {
  const q = query.q.toLowerCase();
  const searched = rows.filter((r) => !q || [r.company_name, r.slug, r.email, r.owner_name].some((v) => text(v).includes(q)));
  const byPlan = searched.filter((r) => query.plan === 'all' || r.plan_id === query.plan);
  const counts: Record<StatusFilter, number> = { all: byPlan.length, trial: 0, active: 0, expired: 0, suspended: 0 };
  for (const r of byPlan) counts[r.status] += 1;
  const filtered = byPlan.filter((r) => query.status === 'all' || r.status === query.status);
  const sign = query.dir === 'asc' ? 1 : -1;
  const sorted = [...filtered].sort((a, b) => {
    let diff = 0;
    if (query.sort === 'signup') diff = Date.parse(a.created_at) - Date.parse(b.created_at);
    else if (query.sort === 'mrr') diff = a.mrr_piasters - b.mrr_piasters;
    else if (query.sort === 'name') diff = a.company_name.localeCompare(b.company_name, 'ar');
    else diff = Date.parse(a.trial_ends_at) - Date.parse(b.trial_ends_at);
    return diff * sign || a.id.localeCompare(b.id);
  });
  return { ...paginate(sorted, query.page), counts };
}

// ---------------- Attention queue (overview) ----------------
export type AttentionReason = 'stale' | 'no_active_owner' | 'payment_failed' | 'trial_ending' | 'period_ending';

export interface AttentionItem {
  vendor_id: string;
  company_name: string;
  reason: AttentionReason;
  days_left: number | null;
  stored_status: SubscriptionStatus;
}

const REASON_ORDER: Record<AttentionReason, number> = { stale: 0, no_active_owner: 1, payment_failed: 2, trial_ending: 3, period_ending: 4 };

/** What needs an operator today (design.md §7.1). One item per tenant and reason. */
export function attentionQueue(
  rows: readonly TenantRow[],
  payments: readonly { vendor_id: string; status: string; paid_at: string }[],
  staff: readonly { vendor_id: string; is_owner: boolean; is_active: boolean }[],
  now: number
): AttentionItem[] {
  const items: AttentionItem[] = [];
  for (const r of rows) {
    const item = (reason: AttentionReason): AttentionItem => ({ vendor_id: r.id, company_name: r.company_name, reason, days_left: r.days_left, stored_status: r.stored_status });
    if (r.stale) items.push(item('stale'));
    if (!staff.some((s) => s.vendor_id === r.id && s.is_owner && s.is_active)) items.push(item('no_active_owner'));
    const own = payments.filter((p) => p.vendor_id === r.id).sort((a, b) => Date.parse(b.paid_at) - Date.parse(a.paid_at));
    const lastFailure = own.find((p) => p.status === 'failed');
    if (lastFailure && now - Date.parse(lastFailure.paid_at) <= 14 * DAY_MS && !own.some((p) => p.status === 'completed' && Date.parse(p.paid_at) > Date.parse(lastFailure.paid_at))) {
      items.push(item('payment_failed'));
    }
    if (!r.stale && r.days_left !== null && r.days_left <= 7) {
      if (r.stored_status === 'trial') items.push(item('trial_ending'));
      else if (r.stored_status === 'active') items.push(item('period_ending'));
    }
  }
  return items.sort((a, b) => REASON_ORDER[a.reason] - REASON_ORDER[b.reason] || (a.days_left ?? -1) - (b.days_left ?? -1) || a.vendor_id.localeCompare(b.vendor_id));
}

// ---------------- Tenant staff directory ----------------
export interface StaffQuery {
  q: string;
  tenant: string;
  role: string;
  state: 'all' | 'active' | 'inactive' | 'owners';
  page: number;
}

export function readStaffQuery(params: Params): StaffQuery {
  const state = one(params, 'state');
  const page = Number(one(params, 'page'));
  return {
    q: one(params, 'q').trim().slice(0, 80),
    tenant: one(params, 'tenant') || 'all',
    role: one(params, 'role') || 'all',
    state: state === 'active' || state === 'inactive' || state === 'owners' ? state : 'all',
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

export function queryStaff<T extends { name: string; email?: string | null; vendor_id: string; role: string; is_active: boolean; is_owner: boolean }>(rows: readonly T[], query: StaffQuery): Paged<T> {
  const q = query.q.toLowerCase();
  const filtered = rows
    .filter((r) => !q || text(r.name).includes(q) || text(r.email).includes(q))
    .filter((r) => query.tenant === 'all' || r.vendor_id === query.tenant)
    .filter((r) => query.role === 'all' || r.role === query.role)
    .filter((r) => (query.state === 'active' ? r.is_active : query.state === 'inactive' ? !r.is_active : query.state === 'owners' ? r.is_owner : true))
    .sort((a, b) => a.vendor_id.localeCompare(b.vendor_id) || Number(b.is_owner) - Number(a.is_owner) || a.name.localeCompare(b.name, 'ar'));
  return paginate(filtered, query.page);
}

// ---------------- Payments (aggregate billing) ----------------
export interface PaymentQuery {
  status: 'all' | 'completed' | 'failed' | 'pending';
  method: string;
  tenant: string;
  from: string;
  to: string;
  page: number;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function readPaymentQuery(params: Params): PaymentQuery {
  const status = one(params, 'status');
  const page = Number(one(params, 'page'));
  const from = one(params, 'from');
  const to = one(params, 'to');
  return {
    status: status === 'completed' || status === 'failed' || status === 'pending' ? status : 'all',
    method: one(params, 'method') || 'all',
    tenant: one(params, 'tenant') || 'all',
    from: DATE.test(from) ? from : '',
    to: DATE.test(to) ? to : '',
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

export function queryPayments<T extends { vendor_id: string; status: string; payment_method: string; paid_at: string }>(rows: readonly T[], query: PaymentQuery): Paged<T> {
  const from = query.from ? Date.parse(`${query.from}T00:00:00.000Z`) : Number.NEGATIVE_INFINITY;
  const to = query.to ? Date.parse(`${query.to}T23:59:59.999Z`) : Number.POSITIVE_INFINITY;
  const filtered = rows
    .filter((p) => query.status === 'all' || p.status === query.status)
    .filter((p) => query.method === 'all' || p.payment_method === query.method)
    .filter((p) => query.tenant === 'all' || p.vendor_id === query.tenant)
    .filter((p) => {
      const t = Date.parse(p.paid_at);
      return t >= from && t <= to;
    })
    .sort((a, b) => Date.parse(b.paid_at) - Date.parse(a.paid_at));
  return paginate(filtered, query.page);
}
