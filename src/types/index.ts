// ============================================================
// Core Domain Types â€” eCourier
// Mirrors the Supabase/Postgres schema in supabase/migrations/
// ============================================================

import type { DayInput, PayTerms, PayslipLine, PayslipResult, ServiceFee, WeeklyExtras } from '@/lib/payroll/engine';
import type { PayoutMethod } from '@/lib/payroll/rules';
import type { PlatformAuditAction } from '@/lib/platform/audit';
import type { EntitlementKey, EntitlementOverride, EntitlementValue, EntitlementValues } from '@/lib/platform/entitlements';
import type { BillingInterval, CouponDiscount } from '@/lib/platform/coupons';

export type { DayInput, PayTerms, PayslipLine, PayslipResult, ServiceFee, WeeklyExtras, PayoutMethod, PlatformAuditAction };
export type { EntitlementKey, EntitlementOverride, EntitlementValue, EntitlementValues, BillingInterval, CouponDiscount };

export type SubscriptionStatus = 'trial' | 'active' | 'expired' | 'suspended';
export type VehicleType = 'motorcycle' | 'scooter' | 'bicycle';
export type ApplicantStatus =
  | 'new'
  | 'screening'
  | 'documents_pending'
  | 'onboarding'
  | 'activated'
  | 'rejected';
export type AuthorType = 'vendor' | 'supervisor' | 'applicant';
export type PaymentStatus = 'pending' | 'completed' | 'failed';

export interface CalculatorSettings {
  base_shift_rate: number;
  avg_orders_per_shift: number;
  per_order_bonus: number;
  peak_hour_bonus: number;
}

/**
 * Platform operator roles (the people who run the SaaS, not a tenant's team). Roles map to named
 * permissions in src/lib/platform/permissions.ts; /api/admin routes check permissions, never roles.
 */
export type PlatformRole = 'super_admin' | 'support';

/** A platform operator account (/admin). Unrelated to tenant staff (Supervisor). */
export interface SuperAdmin {
  id: string;
  /** Login identifier, unique case-insensitively, stored lowercase. */
  email: string;
  name: string;
  role: PlatformRole;
  /** False = cannot sign in; open sessions (and support sessions) stop on the next request. */
  is_active: boolean;
  /** scrypt hash (src/lib/security/password.ts). Never sent to a browser. */
  password_hash?: string | null;
  must_change_password: boolean;
  last_login_at?: string | null;
  created_at: string;
}

/** Operator shape sent to a browser: everything except the password hash. */
export type PlatformOperator = Omit<SuperAdmin, 'password_hash'>;

/** One append-only entry of the platform audit log (design.md §6.6, §10). */
export interface PlatformAuditEvent {
  id: string;
  at: string;
  actor_type: 'operator' | 'system';
  actor_id: string | null;
  /** The operator's email at the time, or «النظام». */
  actor_label: string;
  action: PlatformAuditAction;
  vendor_id: string | null;
  target_type: 'tenant' | 'plan' | 'coupon' | 'operator' | 'staff' | 'payment' | 'site' | 'lead' | null;
  target_id: string | null;
  /** Readable Arabic sentence shown in the activity feeds. */
  summary: string;
  reason: string | null;
  /** Before/after of the changed fields. Never passwords, hashes, tokens or national ids. */
  details: Record<string, unknown>;
}

export type LandingIcon =
  | 'wallet'
  | 'calendar-clock'
  | 'user-check'
  | 'radar'
  | 'graduation-cap'
  | 'map-pinned'
  | 'clipboard-check'
  | 'shield-check'
  | 'truck'
  | 'phone'
  | 'star'
  | 'heart-handshake'
  | 'clock'
  | 'bike';

export interface LandingFeature { icon: LandingIcon; title: string; description: string }
export interface LandingStep { icon: LandingIcon; title: string; description: string }
export interface LandingFaq { question: string; answer: string }
export interface LandingCustomSection { id: string; title: string; description: string; items: { title: string; description: string }[] }
export type LandingSectionKey = 'calculator' | 'why' | 'how' | 'apply' | 'faq' | `custom:${string}`;
export interface LandingContent {
  version: 1;
  hero: { title: string; subtitle: string };
  why_join_us: { title: string; items: LandingFeature[] };
  how_it_works: { title: string; description: string; steps: LandingStep[] };
  faq: { title: string; items: LandingFaq[] };
  custom_sections: LandingCustomSection[];
  sections_order: LandingSectionKey[];
}

export interface Vendor {
  id: string;
  company_name: string;
  owner_name: string;
  email: string;
  phone: string;
  logo_url?: string | null;
  /** Storage id behind logo_url (src/lib/branding/logo.ts); served by the public GET /api/vendors/[id]/logo. */
  logo_file_id?: string | null;
  slug: string;
  theme_color: string;
  font_family: string;
  calculator_settings: CalculatorSettings;
  /** Editable plain-text content and section order for /v/[slug]; null uses characterized defaults. */
  landing_content?: LandingContent | null;
  subscription_status: SubscriptionStatus;
  trial_ends_at: string;
  subscription_ends_at?: string | null;
  created_at: string;
}

/**
 * What a team member may do. Each role maps to a fixed set of permissions in
 * src/lib/staff/permissions.ts; API routes check permissions, never role names.
 */
export type SupervisorRole = 'accounts' | 'activations' | 'recruiter' | 'supervisor_full';

/** A member of the hiring company's team, including the owner (is_owner, always supervisor_full). */
export interface Supervisor {
  id: string;
  vendor_id: string;
  name: string;
  /** Login identifier, unique across all companies (case-insensitive). Null only on legacy rows that cannot sign in. */
  email?: string | null;
  phone: string;
  role: SupervisorRole;
  /** False = cannot sign in; existing sessions stop working on the next request. */
  is_active: boolean;
  /** One per company. Cannot be deactivated, deleted or demoted. */
  is_owner: boolean;
  /** scrypt hash (src/lib/security/password.ts); null until the account gets a password. */
  password_hash?: string | null;
  must_change_password: boolean;
  last_login_at?: string | null;
  created_at: string;
}

/** Supervisor shape sent to the team's browser: everything except the password hash. */
export type TeamSupervisor = Omit<Supervisor, 'password_hash'>;

export interface ServiceZone {
  id: string;
  vendor_id: string;
  zone_name: string;
  is_active: boolean;
  created_at: string;
}

export type Gender = 'male' | 'female';

export type DocumentTypeCode = 'national_id_front' | 'national_id_back' | 'driving_license' | 'criminal_record';
export type DocumentUploader = 'applicant' | 'vendor';

/** One current document of an applicant. The file bytes live in private storage (src/lib/storage.ts). */
export interface ApplicantDocument {
  /** Storage id; null for seeded demo documents that have no real file. */
  file_id: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  original_name: string | null;
  uploaded_at: string;
  uploaded_by: DocumentUploader;
  /** YYYY-MM-DD, driving license. */
  expires_on: string | null;
  /** YYYY-MM-DD, criminal record certificate. */
  issued_on: string | null;
}

export type ApplicantDocuments = Partial<Record<DocumentTypeCode, ApplicantDocument>>;

/** A document as shown in a browser: metadata plus a signed, short-lived link to the file. */
export interface DocumentView {
  type: DocumentTypeCode;
  url: string | null;
  /** Seeded demo document without a file. */
  sample: boolean;
  mime_type: string | null;
  size_bytes: number | null;
  original_name: string | null;
  uploaded_at: string;
  uploaded_by: DocumentUploader;
  expires_on: string | null;
  issued_on: string | null;
}

export interface Applicant {
  id: string;
  vendor_id: string;
  application_code: string;
  full_name: string;
  /** Local Egyptian form, 01XXXXXXXXX. */
  phone: string;
  password_hash: string;
  national_id: string;
  /** Derived on the server from the national ID: YYYY-MM-DD. */
  birth_date: string;
  /** Derived from the 13th digit of the national ID. */
  gender: Gender;
  /** Digits 8-9 of the national ID. */
  governorate_code: string;
  vehicle_type: VehicleType;
  zone_id?: string | null;
  assigned_supervisor_id?: string | null;
  status: ApplicantStatus;
  documents: ApplicantDocuments;
  /** Work assignment (set from the applicant's file once hired). */
  project_id: string | null;
  branch_id: string | null;
  /** How the courier gets paid; chosen in the portal or by the team. */
  payout_method: PayoutMethod | null;
  /** Wallet number or bank account; masked in lists. */
  payout_account: string | null;
  /** Courier portal account; null until the team creates it. */
  portal_username: string | null;
  portal_password_hash: string | null;
  portal_must_change_password: boolean;
  portal_last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

/** Applicant shape sent to the hiring team's browser: everything except passwords. */
export type DashboardApplicant = Omit<Applicant, 'password_hash' | 'portal_password_hash'>;

/**
 * Applicant shape exposed to the public tracking portal: no credentials and no identity data.
 * Documents travel separately as DocumentView (with signed links).
 */
export type TrackedApplicant = Omit<
  Applicant,
  | 'password_hash'
  | 'portal_password_hash'
  | 'national_id'
  | 'birth_date'
  | 'gender'
  | 'governorate_code'
  | 'documents'
  | 'payout_method'
  | 'payout_account'
  | 'portal_must_change_password'
  | 'portal_last_login_at'
> & {
  /** Whether a courier portal account exists (so the tracking page can point to it). */
  has_portal_account: boolean;
};

/** Applicant shape the courier portal sends to its own owner's browser. */
export type PortalApplicant = Omit<Applicant, 'password_hash' | 'portal_password_hash' | 'national_id' | 'documents'>;

export interface ApplicantNote {
  id: string;
  applicant_id: string;
  author_type: AuthorType;
  author_id: string;
  author_name: string;
  message: string;
  is_public_to_applicant: boolean;
  created_at: string;
}

export type PaymentSource = 'manual' | 'gateway';

/** A platform billing payment or failure for one tenant (design.md §6.5). Money in integer piasters. */
export interface PaymentLog {
  id: string;
  vendor_id: string;
  /** Integer piasters (100 = 1 EGP). Replaces the old pounds `amount`. */
  amount_piasters: number;
  /** vodafone_cash | instapay | card | bank_transfer | cash (labels in PAYMENT_METHOD_LABELS). */
  payment_method: string;
  status: PaymentStatus;
  /** Payment time, or the attempt time for a failure. */
  paid_at: string;
  plan_id: string | null;
  billing_interval: BillingInterval | null;
  /** The period this payment covers. */
  period_start: string | null;
  period_end: string | null;
  /** Transfer or wallet reference. */
  reference: string | null;
  /** Failure reason and other remarks. */
  note: string | null;
  /** 'manual' today; 'gateway' for a future webhook, which calls the same applyPayment(). */
  source: PaymentSource;
  /** Gateway transaction id (unique per source, so a replayed webhook is refused). */
  external_id: string | null;
  /** Operator id for manual entries. */
  recorded_by: string | null;
  created_at: string;
}

// ============================================================
// Platform plans, subscriptions, entitlements and coupons (supabase/migrations/0006_platform_admin.sql)
// ============================================================

export interface Plan {
  id: string;
  /** /^[a-z0-9-]{2,32}$/, unique and immutable. */
  code: string;
  name: string;
  description: string;
  currency: 'EGP';
  monthly_price_piasters: number;
  /** For 12 months paid at once. */
  annual_price_piasters: number;
  /** Default trial length when subscribing (0–90). */
  trial_days: number;
  entitlements: EntitlementValues;
  is_archived: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

/**
 * A tenant's commercial terms, 1:1 with the vendor. Status, trial end and period end stay on the
 * Vendor as the single source (design.md D1); this record never reaches the tenant's browser.
 */
export interface VendorSubscription {
  vendor_id: string;
  plan_id: string;
  billing_interval: BillingInterval;
  /** The plan's price for the interval when subscribing, locked until the plan or interval changes. */
  list_price_piasters: number;
  discount_piasters: number;
  /** list − discount: the cost of each period. */
  price_piasters: number;
  coupon_redemption_id: string | null;
  started_at: string;
  /** Null during a trial. */
  current_period_start: string | null;
  external_provider: string | null;
  external_subscription_id: string | null;
  updated_at: string;
}

export interface Coupon {
  id: string;
  /** Stored uppercase, unique. */
  code: string;
  description: string;
  discount: CouponDiscount;
  /** Null = every plan. */
  plan_ids: string[] | null;
  /** Null = any interval; 'annual' = annual subscriptions only. */
  interval: BillingInterval | null;
  starts_at: string;
  ends_at: string | null;
  max_redemptions: number | null;
  once_per_tenant: boolean;
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CouponRedemption {
  id: string;
  coupon_id: string;
  vendor_id: string;
  plan_id: string;
  billing_interval: BillingInterval;
  discount_piasters: number;
  /** Operator id. */
  redeemed_by: string;
  redeemed_at: string;
}

// ============================================================
// Projects, branches and pay terms (supabase/migrations/0003_projects_payroll.sql)
// ============================================================

/** A client the delivery company supplies couriers to (Amazon Now, noon Minutesâ€¦). */
export interface Project {
  id: string;
  vendor_id: string;
  /** Shown to the team and on the courier's payslip. */
  name: string;
  /** The client's name as printed on the "client bonus" line, e.g. "Ø£Ù…Ø§Ø²ÙˆÙ†". */
  client_name: string;
  /** Default pay terms for the project's branches. */
  default_terms: PayTerms;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/** A site of a project in one area, e.g. Amazon Now Â· Ù…Ø¯ÙŠÙ†Ø© Ù†ØµØ±. */
export interface Branch {
  id: string;
  project_id: string;
  name: string;
  /** The service zone this branch serves (optional, suggests the branch when a courier's zone matches). */
  zone_id: string | null;
  /** Null = the branch follows the project's default terms. */
  terms_override: PayTerms | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

// ============================================================
// Weekly payroll
// ============================================================

/** draft: the team only Â· published: the courier sees it as "awaiting payment" Â· paid: closed. */
export type PayslipStatus = 'draft' | 'published' | 'paid';

export interface PayslipPayout {
  method: PayoutMethod | null;
  account: string | null;
  /** Transfer reference typed when marking as paid. */
  reference: string | null;
  paid_at: string | null;
}

export interface Payslip {
  id: string;
  vendor_id: string;
  applicant_id: string;
  project_id: string;
  branch_id: string;
  /** Sunday, YYYY-MM-DD. One payslip per courier per week. */
  week_start: string;
  /** The branch's terms as they were when the payslip was last calculated. */
  terms_snapshot: PayTerms;
  days: DayInput[];
  extras: WeeklyExtras;
  /** Fees of the optional services charged in this week (copied at calculation time). */
  service_fees: ServiceFee[];
  result: PayslipResult;
  status: PayslipStatus;
  payout: PayslipPayout;
  published_at: string | null;
  /** Set when the payslip changed after it was published; cleared on the next publish. */
  updated_after_publish_at: string | null;
  created_at: string;
  updated_at: string;
}

// ============================================================
// Optional services (health insurance, emergency fundâ€¦)
// ============================================================

export interface OptionalService {
  id: string;
  vendor_id: string;
  name: string;
  description: string;
  weekly_fee_piasters: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ServiceSubscription {
  id: string;
  applicant_id: string;
  service_id: string;
  /** Sunday of the first week charged. */
  started_week: string;
  /** Sunday of the first week no longer charged; null while active. */
  ended_week: string | null;
  created_at: string;
}

export interface EarningsBreakdown {
  baseSalary: number;
  orderBonus: number;
  peakBonus: number;
  totalWeekly: number;
}
