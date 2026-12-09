// ============================================================
// Data Access Layer (Repository Pattern)
// ------------------------------------------------------------
// Every page/component reads and writes data through this module.
// Two data sources:
//   - mock (development): an in-memory store seeded from mockData.ts,
//     refused on a production server (assertDemoDataAllowed).
//   - supabase (NEXT_PUBLIC_DATA_SOURCE=supabase): each top-level call
//     runs against a versioned Postgres snapshot (repositoryState.ts),
//     first seeded with createProductionSeed() (plans only, no demo data).
// ============================================================

import {
  mockVendors,
  mockZones,
  mockSupervisors,
  mockApplicants,
  mockNotes,
  mockPayments,
  mockProjects,
  mockBranches,
  mockServices,
  mockSubscriptions,
  mockPayslips,
} from './mockData';
import type {
  Vendor,
  Supervisor,
  SupervisorRole,
  TeamSupervisor,
  SuperAdmin,
  PlatformOperator,
  PlatformRole,
  PlatformAuditEvent,
  PlatformAuditAction,
  Plan,
  VendorSubscription,
  EntitlementKey,
  EntitlementOverride,
  Coupon,
  CouponRedemption,
  ServiceZone,
  Applicant,
  ApplicantDocument,
  ApplicantNote,
  DashboardApplicant,
  DocumentTypeCode,
  PaymentLog,
  ApplicantStatus,
  Project,
  Branch,
  OptionalService,
  ServiceSubscription,
  Payslip,
  PayTerms,
  PayoutMethod,
  PayslipPayout,
  DayInput,
  WeeklyExtras,
  ServiceFee,
} from '@/types';
import {
  mockAuditEvents,
  mockCouponRedemptions,
  mockCoupons,
  mockEntitlementOverrides,
  mockPlans,
  mockVendorSubscriptions,
} from './mockPlatformData';
import { generateAppCode } from './calculator';
import { calculatePayslip } from './payroll/engine';
import { assertDemoDataAllowed, getSupabaseServerClient, usesSupabaseDataSource } from './supabaseServer';
import type { CloseTotals } from './close/engine.ts';
import type { AdvanceRecord, CloseLineRecord, CloseRunRecord, InvoiceLineRecord, VendorChargeRecord, WeekRecord } from './close/records.ts';
import { mockAdvances, mockInvoiceLines, mockVendorCharges, mockWeeks } from './mockCloseData';
import { currentPersistentRepositoryStore, shouldUsePersistentRepositoryState, withPersistentRepositoryState } from './repositoryState.ts';

interface Store {
  vendors: Vendor[];
  zones: ServiceZone[];
  supervisors: Supervisor[];
  applicants: Applicant[];
  notes: ApplicantNote[];
  payments: PaymentLog[];
  projects: Project[];
  branches: Branch[];
  services: OptionalService[];
  subscriptions: ServiceSubscription[];
  payslips: Payslip[];
  /** Platform operators (/admin). Never seeded: the first one comes from env (src/lib/platform/bootstrap.ts). */
  superAdmins: SuperAdmin[];
  /** Platform audit log, append-only. */
  auditEvents: PlatformAuditEvent[];
  plans: Plan[];
  vendorSubscriptions: VendorSubscription[];
  entitlementOverrides: EntitlementOverride[];
  coupons: Coupon[];
  couponRedemptions: CouponRedemption[];
  /** Weekly close: the week, its invoice lines, the vendor charges that land in it, advances, and
   *  the close runs with their lines (supabase/migrations/0016_weekly_close.sql). */
  weeks: WeekRecord[];
  invoiceLines: InvoiceLineRecord[];
  vendorCharges: VendorChargeRecord[];
  advances: AdvanceRecord[];
  closeRuns: CloseRunRecord[];
  closeLines: CloseLineRecord[];
}

// In mock mode this process-local store keeps the existing demo behavior. In Supabase mode each
// repository call runs against a versioned Postgres snapshot selected by the AsyncLocalStorage
// proxy below; nested repository calls share the same snapshot.
function createDemoStore(): Store {
  return structuredClone({
    superAdmins: [],
    auditEvents: [...mockAuditEvents],
    plans: mockPlans.map((p) => ({ ...p, entitlements: { ...p.entitlements } })),
    vendorSubscriptions: [...mockVendorSubscriptions],
    entitlementOverrides: [...mockEntitlementOverrides],
    coupons: [...mockCoupons],
    couponRedemptions: [...mockCouponRedemptions],
    vendors: [...mockVendors],
    zones: [...mockZones],
    supervisors: [...mockSupervisors],
    applicants: [...mockApplicants],
    notes: [...mockNotes],
    payments: [...mockPayments],
    projects: [...mockProjects],
    branches: [...mockBranches],
    services: [...mockServices],
    subscriptions: [...mockSubscriptions],
    payslips: [...mockPayslips],
    weeks: mockWeeks.map((week) => ({ ...week })),
    invoiceLines: mockInvoiceLines.map((line) => ({ ...line })),
    vendorCharges: mockVendorCharges.map((charge) => ({ ...charge })),
    advances: mockAdvances.map((advance) => ({ ...advance })),
    closeRuns: [],
    closeLines: [],
  });
}

/**
 * The first state of a real (Supabase) database: the plan catalogue only. Demo tenants, staff,
 * applicants and payslips carry published passwords, so they never enter a persistent store;
 * tenants are created from /admin and the first operator from env (src/lib/platform/bootstrap.ts).
 */
export function createProductionSeed(): Store {
  return structuredClone({
    superAdmins: [],
    auditEvents: [],
    plans: mockPlans.map((p) => ({ ...p, entitlements: { ...p.entitlements } })),
    vendorSubscriptions: [],
    entitlementOverrides: [],
    coupons: [],
    couponRedemptions: [],
    vendors: [],
    zones: [],
    supervisors: [],
    applicants: [],
    notes: [],
    payments: [],
    projects: [],
    branches: [],
    services: [],
    subscriptions: [],
    payslips: [],
    weeks: [],
    invoiceLines: [],
    vendorCharges: [],
    advances: [],
    closeRuns: [],
    closeLines: [],
  });
}

const globalStore = globalThis as typeof globalThis & { __deliveryflowDbV6?: Store };
let memoryDb: Store | null = null;
/** The process-local demo store, created on first use and refused on a production server. */
function demoStore(): Store {
  assertDemoDataAllowed();
  return (memoryDb ??= globalStore.__deliveryflowDbV6 ??= createDemoStore());
}
const db = new Proxy({} as Store, {
  get(_target, property) {
    return Reflect.get(currentPersistentRepositoryStore<Store>() ?? demoStore(), property);
  },
  set(_target, property, value) {
    return Reflect.set(currentPersistentRepositoryStore<Store>() ?? demoStore(), property, value);
  },
});

/** Simulated latency for the in-memory demo only; real (Supabase) reads and writes never wait. */
function delay<T>(value: T, ms = 120): Promise<T> {
  if (usesSupabaseDataSource()) return Promise.resolve(value);
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

/** Collision-free ids even when two records are created in the same millisecond. */
function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

/** One optimistic transaction for route-level checks followed by one or more repository writes. */
export async function withRepositoryWrite<TResult>(operation: () => Promise<TResult>): Promise<TResult> {
  if (shouldUsePersistentRepositoryState()) return withPersistentRepositoryState(createProductionSeed, true, operation);
  return operation();
}

/**
 * One consistent snapshot for a group of reads: in Supabase mode the state is loaded once instead
 * of once per repository call (e.g. a payroll week reads every courier's subscriptions).
 */
export async function withRepositoryRead<TResult>(operation: () => Promise<TResult>): Promise<TResult> {
  if (shouldUsePersistentRepositoryState()) return withPersistentRepositoryState(createProductionSeed, false, operation);
  return operation();
}

// ---------------- Vendors ----------------

export async function getVendors(): Promise<Vendor[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getVendors());
  }
  return delay([...db.vendors]);
}

export async function getVendorBySlug(slug: string): Promise<Vendor | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getVendorBySlug(slug));
  }
  return delay(db.vendors.find((v) => v.slug === slug) ?? null);
}

export async function getVendorById(id: string): Promise<Vendor | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getVendorById(id));
  }
  return delay(db.vendors.find((v) => v.id === id) ?? null);
}

export async function isSlugTaken(slug: string, exceptVendorId?: string): Promise<boolean> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => isSlugTaken(slug, exceptVendorId));
  }
  return delay(db.vendors.some((v) => v.id !== exceptVendorId && v.slug === slug));
}

export async function isVendorEmailTaken(email: string, exceptVendorId?: string): Promise<boolean> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => isVendorEmailTaken(email, exceptVendorId));
  }
  const wanted = email.trim().toLowerCase();
  return delay(db.vendors.some((v) => v.id !== exceptVendorId && v.email.toLowerCase() === wanted));
}

export type NewVendorInput = Omit<Vendor, 'id' | 'created_at'>;

/** Platform provisioning only (src/lib/platform/service.ts provisionTenant). */
export async function createVendor(input: NewVendorInput): Promise<Vendor> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => createVendor(input));
  }
  const vendor: Vendor = { ...input, id: uid('v'), created_at: new Date().toISOString() };
  db.vendors.push(vendor);
  return delay(vendor);
}

export async function updateVendor(id: string, patch: Partial<Vendor>): Promise<Vendor | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => updateVendor(id, patch));
  }
  const idx = db.vendors.findIndex((v) => v.id === id);
  if (idx === -1) return delay(null);
  db.vendors[idx] = { ...db.vendors[idx], ...patch };
  return delay(db.vendors[idx]);
}

// ---------------- Service Zones ----------------

export async function getZonesByVendor(vendorId: string): Promise<ServiceZone[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getZonesByVendor(vendorId));
  }
  return delay(db.zones.filter((z) => z.vendor_id === vendorId));
}

export async function addZone(vendorId: string, zoneName: string): Promise<ServiceZone> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => addZone(vendorId, zoneName));
  }
  const zone: ServiceZone = {
    id: uid('z'),
    vendor_id: vendorId,
    zone_name: zoneName,
    is_active: true,
    created_at: new Date().toISOString(),
  };
  db.zones.push(zone);
  return delay(zone);
}

export async function getZoneById(id: string): Promise<ServiceZone | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getZoneById(id));
  }
  return delay(db.zones.find((z) => z.id === id) ?? null);
}

export async function removeZone(id: string): Promise<void> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => removeZone(id));
  }
  db.zones = db.zones.filter((z) => z.id !== id);
  // Same as ON DELETE SET NULL in the schema.
  db.applicants = db.applicants.map((a) => (a.zone_id === id ? { ...a, zone_id: null } : a));
  return delay(undefined);
}

// ---------------- Supervisors (the hiring company's team) ----------------

/** What the team's browser may see about a colleague: never the password hash. */
export function withoutStaffCredentials({ password_hash: _password, ...supervisor }: Supervisor): TeamSupervisor {
  return supervisor;
}

export async function getSupervisorsByVendor(vendorId: string): Promise<Supervisor[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getSupervisorsByVendor(vendorId));
  }
  return delay(db.supervisors.filter((s) => s.vendor_id === vendorId));
}

export async function getSupervisorById(id: string): Promise<Supervisor | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getSupervisorById(id));
  }
  return delay(db.supervisors.find((s) => s.id === id) ?? null);
}

/** Login lookup across all companies; emails are compared case-insensitively (unique index on lower(email)). */
export async function getSupervisorByEmail(email: string): Promise<Supervisor | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getSupervisorByEmail(email));
  }
  const wanted = email.trim().toLowerCase();
  if (!wanted) return delay(null);
  return delay(db.supervisors.find((s) => s.email?.toLowerCase() === wanted) ?? null);
}

export async function isSupervisorEmailTaken(email: string, exceptId?: string): Promise<boolean> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => isSupervisorEmailTaken(email, exceptId));
  }
  const wanted = email.trim().toLowerCase();
  return delay(db.supervisors.some((s) => s.id !== exceptId && s.email?.toLowerCase() === wanted));
}

export interface NewSupervisorInput {
  name: string;
  phone: string;
  email: string;
  role: SupervisorRole;
  /** Hash of the one-time password the owner hands over; the member must change it on first login. */
  password_hash: string;
  /** Only the platform's tenant provisioning creates an owner row (one per tenant). */
  is_owner?: boolean;
}

export async function addSupervisor(vendorId: string, input: NewSupervisorInput): Promise<Supervisor> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => addSupervisor(vendorId, input));
  }
  const supervisor: Supervisor = {
    id: uid('s'),
    vendor_id: vendorId,
    name: input.name,
    phone: input.phone,
    email: input.email.trim().toLowerCase(),
    role: input.is_owner ? 'supervisor_full' : input.role,
    is_active: true,
    is_owner: input.is_owner === true,
    password_hash: input.password_hash,
    must_change_password: true,
    last_login_at: null,
    created_at: new Date().toISOString(),
  };
  db.supervisors.push(supervisor);
  return delay(supervisor);
}

export type SupervisorPatch = Partial<Pick<Supervisor, 'name' | 'phone' | 'email' | 'role' | 'is_active'>>;

/** Profile and access changes. Owner and self-lockout rules are enforced by the route, not here. */
export async function updateSupervisor(id: string, patch: SupervisorPatch): Promise<Supervisor | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => updateSupervisor(id, patch));
  }
  const idx = db.supervisors.findIndex((s) => s.id === id);
  if (idx === -1) return delay(null);
  const email = patch.email === undefined ? undefined : patch.email?.trim().toLowerCase() ?? null;
  db.supervisors[idx] = { ...db.supervisors[idx], ...patch, ...(email === undefined ? {} : { email }) };
  return delay(db.supervisors[idx]);
}

/** New hash; a changed hash invalidates every session token signed with the old one. */
export async function setSupervisorPassword(id: string, passwordHash: string, mustChange: boolean): Promise<Supervisor | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => setSupervisorPassword(id, passwordHash, mustChange));
  }
  const idx = db.supervisors.findIndex((s) => s.id === id);
  if (idx === -1) return delay(null);
  db.supervisors[idx] = { ...db.supervisors[idx], password_hash: passwordHash, must_change_password: mustChange };
  return delay(db.supervisors[idx]);
}

export async function recordStaffLogin(id: string): Promise<void> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => recordStaffLogin(id));
  }
  const idx = db.supervisors.findIndex((s) => s.id === id);
  if (idx !== -1) db.supervisors[idx] = { ...db.supervisors[idx], last_login_at: new Date().toISOString() };
  return delay(undefined);
}

export async function removeSupervisor(id: string): Promise<void> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => removeSupervisor(id));
  }
  db.supervisors = db.supervisors.filter((s) => s.id !== id);
  // Same as ON DELETE SET NULL in the schema.
  db.applicants = db.applicants.map((a) =>
    a.assigned_supervisor_id === id ? { ...a, assigned_supervisor_id: null } : a
  );
  return delay(undefined);
}

// ---------------- Applicants ----------------

/** What the dashboard (and any response to it) may carry: never a password. */
export function withoutCredentials({ password_hash: _password, portal_password_hash: _portal, ...applicant }: Applicant): DashboardApplicant {
  return applicant;
}

/**
 * For screens that never need identity data (payroll) and for roles without `applicants.documents`:
 * the national id keeps its last four digits only and the documents map is empty. Birth date,
 * gender and governorate stay (they are shown on cards and are not the id itself).
 */
export function withoutIdentity<T extends DashboardApplicant>(applicant: T): T {
  return { ...applicant, national_id: applicant.national_id.replace(/^\d+(?=\d{4}$)/, (digits) => '*'.repeat(digits.length)), documents: {} };
}

export async function getApplicantsByVendor(vendorId: string): Promise<Applicant[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getApplicantsByVendor(vendorId));
  }
  return delay(db.applicants.filter((a) => a.vendor_id === vendorId));
}

/** Platform-wide list (super admin KPIs). */
export async function getAllApplicants(): Promise<Applicant[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getAllApplicants());
  }
  return delay([...db.applicants]);
}

export async function getApplicantById(id: string): Promise<Applicant | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getApplicantById(id));
  }
  return delay(db.applicants.find((a) => a.id === id) ?? null);
}

export async function getApplicantByCode(code: string): Promise<Applicant | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getApplicantByCode(code));
  }
  return delay(db.applicants.find((a) => a.application_code === code) ?? null);
}

export async function updateApplicantStatus(
  id: string,
  status: ApplicantStatus
): Promise<Applicant | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => updateApplicantStatus(id, status));
  }
  const idx = db.applicants.findIndex((a) => a.id === id);
  if (idx === -1) return delay(null);
  db.applicants[idx] = {
    ...db.applicants[idx],
    status,
    updated_at: new Date().toISOString(),
  };
  return delay(db.applicants[idx]);
}

export async function assignSupervisor(
  applicantId: string,
  supervisorId: string | null
): Promise<Applicant | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => assignSupervisor(applicantId, supervisorId));
  }
  const idx = db.applicants.findIndex((a) => a.id === applicantId);
  if (idx === -1) return delay(null);
  db.applicants[idx] = {
    ...db.applicants[idx],
    assigned_supervisor_id: supervisorId,
    updated_at: new Date().toISOString(),
  };
  return delay(db.applicants[idx]);
}

/** Which identity already applied to this company, if any (one application per national ID and per phone). */
export async function findDuplicateApplicant(
  vendorId: string,
  nationalId: string,
  phone: string
): Promise<'national_id' | 'phone' | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => findDuplicateApplicant(vendorId, nationalId, phone));
  }
  const mine = db.applicants.filter((a) => a.vendor_id === vendorId);
  if (mine.some((a) => a.national_id === nationalId)) return delay('national_id');
  if (mine.some((a) => a.phone === phone)) return delay('phone');
  return delay(null);
}

export type CreateApplicantInput = Pick<
  Applicant,
  | 'vendor_id'
  | 'full_name'
  | 'phone'
  | 'password_hash'
  | 'national_id'
  | 'birth_date'
  | 'gender'
  | 'governorate_code'
  | 'vehicle_type'
  | 'zone_id'
  | 'documents'
>;

export async function createApplicant(input: CreateApplicantInput): Promise<Applicant> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => createApplicant(input));
  }
  const now = new Date().toISOString();
  const applicant: Applicant = {
    ...input,
    id: uid('a'),
    application_code: generateAppCode(new Set(db.applicants.map((a) => a.application_code))),
    assigned_supervisor_id: null,
    status: 'new',
    project_id: null,
    branch_id: null,
    payout_method: null,
    payout_account: null,
    portal_username: null,
    portal_password_hash: null,
    portal_must_change_password: false,
    portal_last_login_at: null,
    created_at: now,
    updated_at: now,
  };
  db.applicants.push(applicant);
  return delay(applicant);
}

/** Zone, project/branch and payout details, changed from the applicant's file or the portal. */
export type ApplicantWorkPatch = Partial<
  Pick<Applicant, 'zone_id' | 'project_id' | 'branch_id' | 'payout_method' | 'payout_account'>
>;

export async function updateApplicantWork(id: string, patch: ApplicantWorkPatch): Promise<Applicant | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => updateApplicantWork(id, patch));
  }
  const idx = db.applicants.findIndex((a) => a.id === id);
  if (idx === -1) return delay(null);
  db.applicants[idx] = { ...db.applicants[idx], ...patch, updated_at: new Date().toISOString() };
  return delay(db.applicants[idx]);
}

// ---------------- Portal accounts ----------------

export async function getApplicantByPortalUsername(vendorId: string, username: string): Promise<Applicant | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getApplicantByPortalUsername(vendorId, username));
  }
  return delay(db.applicants.find((a) => a.vendor_id === vendorId && a.portal_username === username) ?? null);
}

export async function isPortalUsernameTaken(vendorId: string, username: string, exceptApplicantId?: string): Promise<boolean> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => isPortalUsernameTaken(vendorId, username, exceptApplicantId));
  }
  return delay(db.applicants.some((a) => a.vendor_id === vendorId && a.portal_username === username && a.id !== exceptApplicantId));
}

export async function setPortalAccount(
  id: string,
  account: { portal_username: string; portal_password_hash: string; portal_must_change_password: boolean }
): Promise<Applicant | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => setPortalAccount(id, account));
  }
  const idx = db.applicants.findIndex((a) => a.id === id);
  if (idx === -1) return delay(null);
  db.applicants[idx] = { ...db.applicants[idx], ...account, updated_at: new Date().toISOString() };
  return delay(db.applicants[idx]);
}

export async function setPortalPassword(id: string, passwordHash: string): Promise<Applicant | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => setPortalPassword(id, passwordHash));
  }
  const idx = db.applicants.findIndex((a) => a.id === id);
  if (idx === -1) return delay(null);
  db.applicants[idx] = {
    ...db.applicants[idx],
    portal_password_hash: passwordHash,
    portal_must_change_password: false,
    updated_at: new Date().toISOString(),
  };
  return delay(db.applicants[idx]);
}

export async function recordPortalLogin(id: string): Promise<void> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => recordPortalLogin(id));
  }
  const idx = db.applicants.findIndex((a) => a.id === id);
  if (idx !== -1) db.applicants[idx] = { ...db.applicants[idx], portal_last_login_at: new Date().toISOString() };
  return delay(undefined, 0);
}

/**
 * Makes `document` the applicant's current document of its type. Returns the updated applicant and
 * the document it replaced (the caller deletes the replaced file from storage).
 */
export async function setApplicantDocument(
  applicantId: string,
  type: DocumentTypeCode,
  document: ApplicantDocument
): Promise<{ applicant: Applicant; replaced: ApplicantDocument | null } | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => setApplicantDocument(applicantId, type, document));
  }
  const idx = db.applicants.findIndex((a) => a.id === applicantId);
  if (idx === -1) return delay(null);
  const current = db.applicants[idx];
  const replaced = current.documents[type] ?? null;
  db.applicants[idx] = {
    ...current,
    documents: { ...current.documents, [type]: document },
    updated_at: new Date().toISOString(),
  };
  return delay({ applicant: db.applicants[idx], replaced });
}

// ---------------- Applicant Notes ----------------

export async function getNotesByApplicant(applicantId: string): Promise<ApplicantNote[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getNotesByApplicant(applicantId));
  }
  return delay(db.notes.filter((n) => n.applicant_id === applicantId));
}

export async function addNote(
  applicantId: string,
  authorType: ApplicantNote['author_type'],
  authorId: string,
  authorName: string,
  message: string,
  isPublic: boolean
): Promise<ApplicantNote> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => addNote(applicantId, authorType, authorId, authorName, message, isPublic));
  }
  const note: ApplicantNote = {
    id: uid('n'),
    applicant_id: applicantId,
    author_type: authorType,
    author_id: authorId,
    author_name: authorName,
    message,
    is_public_to_applicant: isPublic,
    created_at: new Date().toISOString(),
  };
  db.notes.push(note);
  return delay(note);
}

// ---------------- Payments ----------------

export async function getPaymentsByVendor(vendorId: string): Promise<PaymentLog[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getPaymentsByVendor(vendorId));
  }
  return delay(db.payments.filter((p) => p.vendor_id === vendorId));
}

export async function getAllPayments(): Promise<PaymentLog[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getAllPayments());
  }
  return delay([...db.payments]);
}

// ---------------- Projects & branches ----------------

export async function getProjectsByVendor(vendorId: string): Promise<Project[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getProjectsByVendor(vendorId));
  }
  return delay(db.projects.filter((p) => p.vendor_id === vendorId));
}

export async function getProjectById(id: string): Promise<Project | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getProjectById(id));
  }
  return delay(db.projects.find((p) => p.id === id) ?? null);
}

export async function createProject(
  vendorId: string,
  input: Pick<Project, 'name' | 'client_name' | 'default_terms'>
): Promise<Project> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => createProject(vendorId, input));
  }
  const now = new Date().toISOString();
  const project: Project = { id: uid('pr'), vendor_id: vendorId, ...input, is_active: true, created_at: now, updated_at: now };
  db.projects.push(project);
  return delay(project);
}

export async function updateProject(
  id: string,
  patch: Partial<Pick<Project, 'name' | 'client_name' | 'default_terms' | 'is_active'>>
): Promise<Project | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => updateProject(id, patch));
  }
  const idx = db.projects.findIndex((p) => p.id === id);
  if (idx === -1) return delay(null);
  db.projects[idx] = { ...db.projects[idx], ...patch, updated_at: new Date().toISOString() };
  return delay(db.projects[idx]);
}

export async function getBranchesByVendor(vendorId: string): Promise<Branch[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getBranchesByVendor(vendorId));
  }
  const projectIds = new Set(db.projects.filter((p) => p.vendor_id === vendorId).map((p) => p.id));
  return delay(db.branches.filter((b) => projectIds.has(b.project_id)));
}

export async function getBranchById(id: string): Promise<Branch | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getBranchById(id));
  }
  return delay(db.branches.find((b) => b.id === id) ?? null);
}

export async function createBranch(
  projectId: string,
  input: Pick<Branch, 'name' | 'zone_id' | 'terms_override'>
): Promise<Branch> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => createBranch(projectId, input));
  }
  const now = new Date().toISOString();
  const branch: Branch = { id: uid('br'), project_id: projectId, ...input, is_active: true, created_at: now, updated_at: now };
  db.branches.push(branch);
  return delay(branch);
}

export async function updateBranch(
  id: string,
  patch: Partial<Pick<Branch, 'name' | 'zone_id' | 'terms_override' | 'is_active'>>
): Promise<Branch | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => updateBranch(id, patch));
  }
  const idx = db.branches.findIndex((b) => b.id === id);
  if (idx === -1) return delay(null);
  db.branches[idx] = { ...db.branches[idx], ...patch, updated_at: new Date().toISOString() };
  return delay(db.branches[idx]);
}

export { effectiveTermsOf } from './payroll/format';

// ---------------- Optional services & subscriptions ----------------

export async function getServicesByVendor(vendorId: string): Promise<OptionalService[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getServicesByVendor(vendorId));
  }
  return delay(db.services.filter((s) => s.vendor_id === vendorId));
}

export async function getServiceById(id: string): Promise<OptionalService | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getServiceById(id));
  }
  return delay(db.services.find((s) => s.id === id) ?? null);
}

export async function createService(
  vendorId: string,
  input: Pick<OptionalService, 'name' | 'description' | 'weekly_fee_piasters'>
): Promise<OptionalService> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => createService(vendorId, input));
  }
  const now = new Date().toISOString();
  const service: OptionalService = { id: uid('svc'), vendor_id: vendorId, ...input, is_active: true, created_at: now, updated_at: now };
  db.services.push(service);
  return delay(service);
}

export async function updateService(
  id: string,
  patch: Partial<Pick<OptionalService, 'name' | 'description' | 'weekly_fee_piasters' | 'is_active'>>
): Promise<OptionalService | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => updateService(id, patch));
  }
  const idx = db.services.findIndex((s) => s.id === id);
  if (idx === -1) return delay(null);
  db.services[idx] = { ...db.services[idx], ...patch, updated_at: new Date().toISOString() };
  return delay(db.services[idx]);
}

export async function getSubscriptionsByApplicant(applicantId: string): Promise<ServiceSubscription[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getSubscriptionsByApplicant(applicantId));
  }
  return delay(db.subscriptions.filter((s) => s.applicant_id === applicantId));
}

export async function getSubscriptionsByVendor(vendorId: string): Promise<ServiceSubscription[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getSubscriptionsByVendor(vendorId));
  }
  const serviceIds = new Set(db.services.filter((s) => s.vendor_id === vendorId).map((s) => s.id));
  return delay(db.subscriptions.filter((s) => serviceIds.has(s.service_id)));
}

/** A subscription is charged in a week when it started on or before it and has not ended by it. */
export function subscriptionCoversWeek(subscription: ServiceSubscription, weekStart: string): boolean {
  return subscription.started_week <= weekStart && (subscription.ended_week === null || subscription.ended_week > weekStart);
}

export async function startSubscription(applicantId: string, serviceId: string, startedWeek: string): Promise<ServiceSubscription> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => startSubscription(applicantId, serviceId, startedWeek));
  }
  const subscription: ServiceSubscription = {
    id: uid('sub'),
    applicant_id: applicantId,
    service_id: serviceId,
    started_week: startedWeek,
    ended_week: null,
    created_at: new Date().toISOString(),
  };
  db.subscriptions.push(subscription);
  return delay(subscription);
}

export async function endSubscription(id: string, endedWeek: string): Promise<ServiceSubscription | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => endSubscription(id, endedWeek));
  }
  const idx = db.subscriptions.findIndex((s) => s.id === id);
  if (idx === -1) return delay(null);
  // Ending before it started = never charged: drop it instead of keeping an empty range.
  if (endedWeek <= db.subscriptions[idx].started_week) {
    const [removed] = db.subscriptions.splice(idx, 1);
    return delay({ ...removed, ended_week: removed.started_week });
  }
  db.subscriptions[idx] = { ...db.subscriptions[idx], ended_week: endedWeek };
  return delay(db.subscriptions[idx]);
}

/** The fees charged to an applicant in a week, from the active subscriptions and the services' current fees. */
export async function serviceFeesForWeek(applicantId: string, weekStart: string): Promise<ServiceFee[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => serviceFeesForWeek(applicantId, weekStart));
  }
  const fees: ServiceFee[] = [];
  for (const subscription of db.subscriptions) {
    if (subscription.applicant_id !== applicantId || !subscriptionCoversWeek(subscription, weekStart)) continue;
    const service = db.services.find((s) => s.id === subscription.service_id);
    if (!service) continue;
    fees.push({ service_id: service.id, label: service.name, fee_piasters: service.weekly_fee_piasters });
  }
  return delay(fees, 0);
}

// ---------------- Weekly payslips ----------------

export async function getPayslipsByWeek(vendorId: string, weekStart: string): Promise<Payslip[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getPayslipsByWeek(vendorId, weekStart));
  }
  return delay(db.payslips.filter((p) => p.vendor_id === vendorId && p.week_start === weekStart));
}

export async function getPayslipsByApplicant(applicantId: string): Promise<Payslip[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getPayslipsByApplicant(applicantId));
  }
  return delay([...db.payslips.filter((p) => p.applicant_id === applicantId)].sort((a, b) => (a.week_start < b.week_start ? 1 : -1)));
}

export async function getPayslipsByVendor(vendorId: string): Promise<Payslip[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getPayslipsByVendor(vendorId));
  }
  return delay(db.payslips.filter((p) => p.vendor_id === vendorId));
}

export async function getPayslipById(id: string): Promise<Payslip | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getPayslipById(id));
  }
  return delay(db.payslips.find((p) => p.id === id) ?? null);
}

export async function getPayslip(applicantId: string, weekStart: string): Promise<Payslip | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getPayslip(applicantId, weekStart));
  }
  return delay(db.payslips.find((p) => p.applicant_id === applicantId && p.week_start === weekStart) ?? null);
}

export interface SavePayslipInput {
  applicant: Applicant;
  weekStart: string;
  terms: PayTerms;
  projectId: string;
  branchId: string;
  days: DayInput[];
  extras: WeeklyExtras;
  serviceFees: ServiceFee[];
}

/**
 * Creates or updates the applicant's payslip for the week and recalculates it. A published payslip
 * stays published and is marked as updated; a paid one is not touched (the caller checks first).
 */
export async function savePayslip(input: SavePayslipInput): Promise<Payslip> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => savePayslip(input));
  }
  const now = new Date().toISOString();
  const result = calculatePayslip({
    terms: input.terms,
    week_start: input.weekStart,
    days: input.days,
    extras: input.extras,
    service_fees: input.serviceFees,
  });
  const idx = db.payslips.findIndex((p) => p.applicant_id === input.applicant.id && p.week_start === input.weekStart);
  if (idx === -1) {
    const payslip: Payslip = {
      id: uid('ps'),
      vendor_id: input.applicant.vendor_id,
      applicant_id: input.applicant.id,
      project_id: input.projectId,
      branch_id: input.branchId,
      week_start: input.weekStart,
      terms_snapshot: input.terms,
      days: input.days,
      extras: input.extras,
      service_fees: input.serviceFees,
      result,
      status: 'draft',
      payout: { method: input.applicant.payout_method, account: input.applicant.payout_account, reference: null, paid_at: null },
      published_at: null,
      updated_after_publish_at: null,
      created_at: now,
      updated_at: now,
    };
    db.payslips.push(payslip);
    return delay(payslip);
  }
  const current = db.payslips[idx];
  db.payslips[idx] = {
    ...current,
    project_id: input.projectId,
    branch_id: input.branchId,
    terms_snapshot: input.terms,
    days: input.days,
    extras: input.extras,
    service_fees: input.serviceFees,
    result,
    payout: current.status === 'paid' ? current.payout : { ...current.payout, method: input.applicant.payout_method, account: input.applicant.payout_account },
    updated_after_publish_at: current.status === 'published' ? now : current.updated_after_publish_at,
    updated_at: now,
  };
  return delay(db.payslips[idx]);
}

export async function publishPayslip(id: string): Promise<Payslip | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => publishPayslip(id));
  }
  const idx = db.payslips.findIndex((p) => p.id === id);
  if (idx === -1) return delay(null);
  const now = new Date().toISOString();
  db.payslips[idx] = { ...db.payslips[idx], status: 'published', published_at: now, updated_after_publish_at: null, updated_at: now };
  return delay(db.payslips[idx]);
}

export async function markPayslipPaid(id: string, payout: { method: PayoutMethod; account: string | null; reference: string | null }): Promise<Payslip | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => markPayslipPaid(id, payout));
  }
  const idx = db.payslips.findIndex((p) => p.id === id);
  if (idx === -1) return delay(null);
  const now = new Date().toISOString();
  const paid: PayslipPayout = { method: payout.method, account: payout.account, reference: payout.reference, paid_at: now };
  db.payslips[idx] = { ...db.payslips[idx], status: 'paid', payout: paid, updated_at: now };
  return delay(db.payslips[idx]);
}

/** Back to "published" (the courier still sees it) so the team can correct it. */
export async function reopenPayslip(id: string): Promise<Payslip | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => reopenPayslip(id));
  }
  const idx = db.payslips.findIndex((p) => p.id === id);
  if (idx === -1) return delay(null);
  const now = new Date().toISOString();
  db.payslips[idx] = {
    ...db.payslips[idx],
    status: 'published',
    payout: { ...db.payslips[idx].payout, reference: null, paid_at: null },
    updated_after_publish_at: now,
    updated_at: now,
  };
  return delay(db.payslips[idx]);
}

/** Hides a published payslip from the courier again. */
export async function reopenToDraft(id: string): Promise<Payslip | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => reopenToDraft(id));
  }
  const idx = db.payslips.findIndex((p) => p.id === id);
  if (idx === -1) return delay(null);
  db.payslips[idx] = { ...db.payslips[idx], status: 'draft', published_at: null, updated_after_publish_at: null, updated_at: new Date().toISOString() };
  return delay(db.payslips[idx]);
}

export async function deleteDraftPayslip(id: string): Promise<boolean> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => deleteDraftPayslip(id));
  }
  const idx = db.payslips.findIndex((p) => p.id === id && p.status === 'draft');
  if (idx === -1) return delay(false);
  db.payslips.splice(idx, 1);
  return delay(true);
}

// ============================================================
// Platform (/admin): operators and the audit log
// ------------------------------------------------------------
// Writes go through src/lib/platform/service.ts, which pairs each one with its audit event.
// ============================================================

/** What a browser may see about an operator: never the password hash. */
export function withoutAdminCredentials({ password_hash: _password, ...operator }: SuperAdmin): PlatformOperator {
  return operator;
}

function supabaseRepositoryError(operation: string, error: { code?: string }): Error {
  return new Error(`Supabase repository operation failed: ${operation}${error.code ? ` (${error.code})` : ''}`);
}

export async function getSuperAdmins(): Promise<SuperAdmin[]> {
  if (usesSupabaseDataSource()) {
    const { data, error } = await getSupabaseServerClient().from('super_admins').select('*').order('created_at', { ascending: true });
    if (error) throw supabaseRepositoryError('getSuperAdmins', error);
    return (data ?? []) as SuperAdmin[];
  }
  return delay([...db.superAdmins]);
}

export async function getSuperAdminById(id: string): Promise<SuperAdmin | null> {
  if (usesSupabaseDataSource()) {
    const { data, error } = await getSupabaseServerClient().from('super_admins').select('*').eq('id', id).maybeSingle();
    if (error) throw supabaseRepositoryError('getSuperAdminById', error);
    return data as SuperAdmin | null;
  }
  return delay(db.superAdmins.find((a) => a.id === id) ?? null);
}

/** Login lookup; emails are compared case-insensitively (unique index on lower(email)). */
export async function getSuperAdminByEmail(email: string): Promise<SuperAdmin | null> {
  const wanted = email.trim().toLowerCase();
  if (!wanted) return delay(null);
  if (usesSupabaseDataSource()) {
    const { data, error } = await getSupabaseServerClient().from('super_admins').select('*').eq('email', wanted).maybeSingle();
    if (error) throw supabaseRepositoryError('getSuperAdminByEmail', error);
    return data as SuperAdmin | null;
  }
  return delay(db.superAdmins.find((a) => a.email.toLowerCase() === wanted) ?? null);
}

export interface NewSuperAdminInput {
  email: string;
  name: string;
  role: PlatformRole;
  password_hash: string;
  must_change_password: boolean;
}

/** Refuses a duplicate email (returns null), so a racing bootstrap or double submit cannot create two rows. */
export async function createSuperAdmin(input: NewSuperAdminInput): Promise<SuperAdmin | null> {
  const email = input.email.trim().toLowerCase();
  if (usesSupabaseDataSource()) {
    const { data, error } = await getSupabaseServerClient()
      .from('super_admins')
      .insert({ ...input, email, is_active: true })
      .select('*')
      .single();
    if (error?.code === '23505') return null;
    if (error) throw supabaseRepositoryError('createSuperAdmin', error);
    return data as SuperAdmin;
  }
  if (db.superAdmins.some((a) => a.email.toLowerCase() === email)) return delay(null);
  const admin: SuperAdmin = {
    id: uid('op'),
    email,
    name: input.name,
    role: input.role,
    is_active: true,
    password_hash: input.password_hash,
    must_change_password: input.must_change_password,
    last_login_at: null,
    created_at: new Date().toISOString(),
  };
  db.superAdmins.push(admin);
  return delay(admin);
}

export type SuperAdminPatch = Partial<Pick<SuperAdmin, 'name' | 'role' | 'is_active'>>;

export async function updateSuperAdmin(id: string, patch: SuperAdminPatch): Promise<SuperAdmin | null> {
  if (usesSupabaseDataSource()) {
    const { data, error } = await getSupabaseServerClient().from('super_admins').update(patch).eq('id', id).select('*').maybeSingle();
    if (error) throw supabaseRepositoryError('updateSuperAdmin', error);
    return data as SuperAdmin | null;
  }
  const idx = db.superAdmins.findIndex((a) => a.id === id);
  if (idx === -1) return delay(null);
  db.superAdmins[idx] = { ...db.superAdmins[idx], ...patch };
  return delay(db.superAdmins[idx]);
}

/** New hash; a changed hash invalidates every operator and support token signed with the old one. */
export async function setSuperAdminPassword(id: string, passwordHash: string, mustChange: boolean): Promise<SuperAdmin | null> {
  if (usesSupabaseDataSource()) {
    const { data, error } = await getSupabaseServerClient()
      .from('super_admins')
      .update({ password_hash: passwordHash, must_change_password: mustChange })
      .eq('id', id)
      .select('*')
      .maybeSingle();
    if (error) throw supabaseRepositoryError('setSuperAdminPassword', error);
    return data as SuperAdmin | null;
  }
  const idx = db.superAdmins.findIndex((a) => a.id === id);
  if (idx === -1) return delay(null);
  db.superAdmins[idx] = { ...db.superAdmins[idx], password_hash: passwordHash, must_change_password: mustChange };
  return delay(db.superAdmins[idx]);
}

export async function recordAdminLogin(id: string): Promise<void> {
  if (usesSupabaseDataSource()) {
    const { error } = await getSupabaseServerClient().from('super_admins').update({ last_login_at: new Date().toISOString() }).eq('id', id);
    if (error) throw supabaseRepositoryError('recordAdminLogin', error);
    return;
  }
  const idx = db.superAdmins.findIndex((a) => a.id === id);
  if (idx !== -1) db.superAdmins[idx] = { ...db.superAdmins[idx], last_login_at: new Date().toISOString() };
  return delay(undefined);
}

export type NewAuditEvent = Omit<PlatformAuditEvent, 'id' | 'at'>;

/** Append-only: there is no update or delete for audit events anywhere in the repository. */
export async function appendAuditEvent(event: NewAuditEvent): Promise<PlatformAuditEvent> {
  if (usesSupabaseDataSource()) {
    const { data, error } = await getSupabaseServerClient().from('platform_audit_events').insert(event).select('*').single();
    if (error) throw supabaseRepositoryError('appendAuditEvent', error);
    return data as PlatformAuditEvent;
  }
  const stored: PlatformAuditEvent = { ...event, id: uid('ae'), at: new Date().toISOString() };
  db.auditEvents.push(stored);
  return delay(stored);
}

export interface AuditQuery {
  vendorId?: string;
  actions?: readonly PlatformAuditAction[];
  /** ISO time; returns events strictly older (paging). */
  before?: string;
  limit?: number;
}

// ---------------- Plans ----------------

export async function getPlans(): Promise<Plan[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getPlans());
  }
  return delay([...db.plans].sort((a, b) => a.sort_order - b.sort_order));
}

export async function getPlanById(id: string): Promise<Plan | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getPlanById(id));
  }
  return delay(db.plans.find((p) => p.id === id) ?? null);
}

export type NewPlanInput = Omit<Plan, 'id' | 'created_at' | 'updated_at' | 'is_archived'>;

/** Refuses a duplicate code (returns null). */
export async function createPlan(input: NewPlanInput): Promise<Plan | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => createPlan(input));
  }
  if (db.plans.some((p) => p.code === input.code)) return delay(null);
  const now = new Date().toISOString();
  const plan: Plan = { ...input, id: uid('pl'), is_archived: false, created_at: now, updated_at: now };
  db.plans.push(plan);
  return delay(plan);
}

export type PlanPatch = Partial<Omit<Plan, 'id' | 'code' | 'currency' | 'created_at' | 'updated_at'>>;

/** The code and currency never change after creation. */
export async function updatePlan(id: string, patch: PlanPatch): Promise<Plan | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => updatePlan(id, patch));
  }
  const idx = db.plans.findIndex((p) => p.id === id);
  if (idx === -1) return delay(null);
  db.plans[idx] = { ...db.plans[idx], ...patch, updated_at: new Date().toISOString() };
  return delay(db.plans[idx]);
}

/** Is the plan referenced by any subscription, payment, coupon or redemption? (design.md D9) */
export async function isPlanReferenced(id: string): Promise<boolean> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => isPlanReferenced(id));
  }
  return delay(
    db.vendorSubscriptions.some((s) => s.plan_id === id) ||
      db.payments.some((p) => p.plan_id === id) ||
      db.coupons.some((c) => c.plan_ids?.includes(id)) ||
      db.couponRedemptions.some((r) => r.plan_id === id)
  );
}

export async function deletePlan(id: string): Promise<boolean> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => deletePlan(id));
  }
  const idx = db.plans.findIndex((p) => p.id === id);
  if (idx === -1) return delay(false);
  db.plans.splice(idx, 1);
  return delay(true);
}

// ---------------- Tenant subscriptions (1:1 with vendors; status and dates stay on the vendor) ----------------

export async function getVendorSubscriptions(): Promise<VendorSubscription[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getVendorSubscriptions());
  }
  return delay([...db.vendorSubscriptions]);
}

export async function getVendorSubscription(vendorId: string): Promise<VendorSubscription | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getVendorSubscription(vendorId));
  }
  return delay(db.vendorSubscriptions.find((s) => s.vendor_id === vendorId) ?? null);
}

export async function saveVendorSubscription(sub: VendorSubscription): Promise<VendorSubscription> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => saveVendorSubscription(sub));
  }
  const stored = { ...sub, updated_at: new Date().toISOString() };
  const idx = db.vendorSubscriptions.findIndex((s) => s.vendor_id === sub.vendor_id);
  if (idx === -1) db.vendorSubscriptions.push(stored);
  else db.vendorSubscriptions[idx] = stored;
  return delay(stored);
}

// ---------------- Entitlement overrides ----------------

export async function getEntitlementOverrides(vendorId: string): Promise<EntitlementOverride[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getEntitlementOverrides(vendorId));
  }
  return delay(db.entitlementOverrides.filter((o) => o.vendor_id === vendorId));
}

/** One override per tenant and key (the SQL primary key): setting replaces any previous one. */
export async function setEntitlementOverride(override: EntitlementOverride): Promise<EntitlementOverride> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => setEntitlementOverride(override));
  }
  db.entitlementOverrides = db.entitlementOverrides.filter((o) => !(o.vendor_id === override.vendor_id && o.key === override.key));
  db.entitlementOverrides.push(override);
  return delay(override);
}

export async function clearEntitlementOverride(vendorId: string, key: EntitlementKey): Promise<EntitlementOverride | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => clearEntitlementOverride(vendorId, key));
  }
  const existing = db.entitlementOverrides.find((o) => o.vendor_id === vendorId && o.key === key) ?? null;
  db.entitlementOverrides = db.entitlementOverrides.filter((o) => !(o.vendor_id === vendorId && o.key === key));
  return delay(existing);
}

// ---------------- Coupons ----------------

export async function getCoupons(): Promise<Coupon[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getCoupons());
  }
  return delay([...db.coupons]);
}

export async function getCouponById(id: string): Promise<Coupon | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getCouponById(id));
  }
  return delay(db.coupons.find((c) => c.id === id) ?? null);
}

/** Codes are unique case-insensitively (stored uppercase). */
export async function getCouponByCode(code: string): Promise<Coupon | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getCouponByCode(code));
  }
  const wanted = code.trim().toUpperCase();
  return delay(db.coupons.find((c) => c.code.toUpperCase() === wanted) ?? null);
}

export type NewCouponInput = Omit<Coupon, 'id' | 'created_at' | 'updated_at'>;

/** Refuses a duplicate code (returns null). */
export async function createCoupon(input: NewCouponInput): Promise<Coupon | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => createCoupon(input));
  }
  if (db.coupons.some((c) => c.code.toUpperCase() === input.code.toUpperCase())) return delay(null);
  const now = new Date().toISOString();
  const coupon: Coupon = { ...input, code: input.code.toUpperCase(), id: uid('cp'), created_at: now, updated_at: now };
  db.coupons.push(coupon);
  return delay(coupon);
}

export async function updateCoupon(id: string, patch: Partial<Omit<Coupon, 'id' | 'code' | 'created_by' | 'created_at' | 'updated_at'>>): Promise<Coupon | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => updateCoupon(id, patch));
  }
  const idx = db.coupons.findIndex((c) => c.id === id);
  if (idx === -1) return delay(null);
  db.coupons[idx] = { ...db.coupons[idx], ...patch, updated_at: new Date().toISOString() };
  return delay(db.coupons[idx]);
}

export async function getCouponRedemptions(filter: { couponId?: string; vendorId?: string } = {}): Promise<CouponRedemption[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getCouponRedemptions(filter));
  }
  return delay(
    db.couponRedemptions.filter((r) => (filter.couponId ? r.coupon_id === filter.couponId : true) && (filter.vendorId ? r.vendor_id === filter.vendorId : true))
  );
}

export async function addCouponRedemption(input: Omit<CouponRedemption, 'id' | 'redeemed_at'>): Promise<CouponRedemption> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => addCouponRedemption(input));
  }
  const redemption: CouponRedemption = { ...input, id: uid('cr'), redeemed_at: new Date().toISOString() };
  db.couponRedemptions.push(redemption);
  return delay(redemption);
}

// ---------------- Platform payments ----------------

export type NewPaymentInput = Omit<PaymentLog, 'id' | 'created_at'>;

/** Refuses a replayed gateway transaction (same source and external id): returns null. */
export async function addPayment(input: NewPaymentInput): Promise<PaymentLog | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => addPayment(input));
  }
  if (input.external_id && db.payments.some((p) => p.source === input.source && p.external_id === input.external_id)) return delay(null);
  const payment: PaymentLog = { ...input, id: uid('p'), created_at: new Date().toISOString() };
  db.payments.push(payment);
  return delay(payment);
}

// ---------------- Tenant staff across all tenants (Req 10, read-only directory) ----------------

export async function getAllSupervisors(): Promise<Supervisor[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getAllSupervisors());
  }
  return delay([...db.supervisors]);
}

/** Newest first. */
export async function getAuditEvents(query: AuditQuery = {}): Promise<PlatformAuditEvent[]> {
  const limit = Math.min(Math.max(query.limit ?? 50, 1), 200);
  if (usesSupabaseDataSource()) {
    let request = getSupabaseServerClient().from('platform_audit_events').select('*').order('at', { ascending: false }).limit(limit);
    if (query.vendorId) request = request.eq('vendor_id', query.vendorId);
    if (query.actions?.length) request = request.in('action', [...query.actions]);
    if (query.before) request = request.lt('at', query.before);
    const { data, error } = await request;
    if (error) throw supabaseRepositoryError('getAuditEvents', error);
    return (data ?? []) as PlatformAuditEvent[];
  }
  const before = query.before ? Date.parse(query.before) : Number.POSITIVE_INFINITY;
  const rows = db.auditEvents
    .filter((e) => (query.vendorId ? e.vendor_id === query.vendorId : true))
    .filter((e) => (query.actions?.length ? query.actions.includes(e.action) : true))
    .filter((e) => Date.parse(e.at) < before)
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    .slice(0, limit);
  return delay(rows);
}

// ============================================================
// Weekly close: weeks, invoice lines, vendor charges, advances, close runs
// ------------------------------------------------------------
// Rows of supabase/migrations/0016_weekly_close.sql. The close itself lives in
// src/lib/close/service.ts; these are the reads and the one write it needs.
// ============================================================

export interface EnsureWeekInput {
  vendor_id: string;
  project_id: string;
  week_start: string;
  week_end: string;
}

export async function getWeekByStart(vendorId: string, projectId: string, weekStart: string): Promise<WeekRecord | null> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getWeekByStart(vendorId, projectId, weekStart));
  }
  return delay(
    db.weeks.find((week) => week.vendor_id === vendorId && week.project_id === projectId && week.week_start === weekStart) ?? null
  );
}

/** The week, created on first use: the first import of a week is what starts it. */
export async function ensureWeek(input: EnsureWeekInput): Promise<WeekRecord> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => ensureWeek(input));
  }
  const existing = db.weeks.find(
    (week) => week.vendor_id === input.vendor_id && week.project_id === input.project_id && week.week_start === input.week_start
  );
  if (existing) return delay(existing);
  const now = new Date().toISOString();
  const week: WeekRecord = {
    id: uid('wk'),
    vendor_id: input.vendor_id,
    project_id: input.project_id,
    week_start: input.week_start,
    week_end: input.week_end,
    state: 'open',
    created_at: now,
    updated_at: now,
  };
  db.weeks.push(week);
  return delay(week);
}

export async function getInvoiceLinesByWeek(weekId: string): Promise<InvoiceLineRecord[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getInvoiceLinesByWeek(weekId));
  }
  return delay(db.invoiceLines.filter((line) => line.week_id === weekId));
}

export async function getVendorChargesByWeek(weekId: string): Promise<VendorChargeRecord[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getVendorChargesByWeek(weekId));
  }
  return delay(db.vendorCharges.filter((charge) => charge.week_id === weekId));
}

export async function getAdvancesByVendor(vendorId: string): Promise<AdvanceRecord[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getAdvancesByVendor(vendorId));
  }
  return delay(db.advances.filter((advance) => advance.vendor_id === vendorId));
}

/** Newest version first. */
export async function getCloseRunsByWeek(weekId: string): Promise<CloseRunRecord[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getCloseRunsByWeek(weekId));
  }
  return delay(db.closeRuns.filter((run) => run.week_id === weekId).sort((a, b) => b.version - a.version));
}

export async function getCloseLinesByRun(closeRunId: string): Promise<CloseLineRecord[]> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, false, () => getCloseLinesByRun(closeRunId));
  }
  return delay(db.closeLines.filter((line) => line.close_run_id === closeRunId));
}

export interface SaveCloseRunInput {
  vendor_id: string;
  week_id: string;
  version: number;
  supersedes_id: string | null;
  state: 'draft' | 'closed';
  totals: CloseTotals;
  created_by: string | null;
  closed_at: string | null;
}

/** Stores one close snapshot: the run header plus one line per courier, and closes the week. */
export async function saveCloseRun(
  input: SaveCloseRunInput,
  lines: Array<Omit<CloseLineRecord, 'id' | 'close_run_id'>>
): Promise<{ run: CloseRunRecord; lines: CloseLineRecord[] }> {
  if (shouldUsePersistentRepositoryState()) {
    return withPersistentRepositoryState(createProductionSeed, true, () => saveCloseRun(input, lines));
  }
  const now = new Date().toISOString();
  const run: CloseRunRecord = {
    id: uid('cr'),
    vendor_id: input.vendor_id,
    week_id: input.week_id,
    version: input.version,
    supersedes_id: input.supersedes_id,
    state: input.state,
    totals: input.totals,
    created_by: input.created_by,
    created_at: now,
    closed_at: input.closed_at,
  };
  db.closeRuns.push(run);
  const stored: CloseLineRecord[] = lines.map((line) => ({ ...line, id: uid('cl'), close_run_id: run.id }));
  db.closeLines.push(...stored);
  const weekIndex = db.weeks.findIndex((week) => week.id === input.week_id);
  if (weekIndex !== -1) {
    db.weeks[weekIndex] = { ...db.weeks[weekIndex], state: 'closed', updated_at: now };
  }
  return delay({ run, lines: stored });
}
