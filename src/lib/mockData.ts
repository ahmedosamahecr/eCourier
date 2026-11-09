import type {
  Vendor,
  Supervisor,
  ServiceZone,
  Applicant,
  ApplicantDocument,
  ApplicantDocuments,
  ApplicantNote,
  PaymentLog,
  ApplicantStatus,
  VehicleType,
  Project,
  Branch,
  OptionalService,
  ServiceSubscription,
  Payslip,
  PayTerms,
} from '@/types';
import { nationalIdCheckDigit, parseNationalId, cairoToday } from './egypt/national-id';
import { EMPTY_EXTRAS, addDays, calculatePayslip, weekRange, weekStartOf } from './payroll/engine';
import { hashPassword } from './security/password';

// ============================================================
// Demo Vendor: شركة التوصيل السريع
// ============================================================

const VENDOR_ID = 'v-001';

export const mockVendor: Vendor = {
  id: VENDOR_ID,
  company_name: 'شركة التوصيل السريع',
  owner_name: 'أحمد الجوهري',
  email: 'owner@fastdelivery.eg',
  phone: '01012345678',
  logo_url: null,
  slug: 'fast-delivery',
  theme_color: '#FF9900',
  font_family: 'Cairo',
  calculator_settings: {
    base_shift_rate: 200,
    avg_orders_per_shift: 15,
    per_order_bonus: 10,
    peak_hour_bonus: 50,
  },
  landing_content: null,
  subscription_status: 'trial',
  trial_ends_at: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
  subscription_ends_at: null,
  created_at: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString(),
};

export const mockVendors: Vendor[] = [
  mockVendor,
  {
    id: 'v-002',
    company_name: 'توصيل النخبة',
    owner_name: 'محمد عبد الله',
    email: 'owner@elitedelivery.eg',
    phone: '01122334455',
    logo_url: null,
    slug: 'elite-delivery',
    theme_color: '#3B82F6',
    font_family: 'Cairo',
    calculator_settings: {
      base_shift_rate: 220,
      avg_orders_per_shift: 18,
      per_order_bonus: 8,
      peak_hour_bonus: 60,
    },
    subscription_status: 'active',
    trial_ends_at: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
    subscription_ends_at: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString(),
    created_at: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'v-003',
    company_name: 'مندوبين مصر',
    owner_name: 'كريم سامي',
    email: 'owner@egyptcouriers.eg',
    phone: '01555667788',
    logo_url: null,
    slug: 'egypt-couriers',
    theme_color: '#10B981',
    font_family: 'Tajawal',
    calculator_settings: {
      base_shift_rate: 190,
      avg_orders_per_shift: 14,
      per_order_bonus: 10,
      peak_hour_bonus: 45,
    },
    subscription_status: 'expired',
    trial_ends_at: new Date(Date.now() - 50 * 24 * 60 * 60 * 1000).toISOString(),
    subscription_ends_at: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    created_at: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'v-004',
    company_name: 'سريع لاين',
    owner_name: 'ياسر فتحي',
    email: 'owner@speedline.eg',
    phone: '01233445566',
    logo_url: null,
    slug: 'speed-line',
    theme_color: '#EF4444',
    font_family: 'Cairo',
    calculator_settings: {
      base_shift_rate: 200,
      avg_orders_per_shift: 15,
      per_order_bonus: 10,
      peak_hour_bonus: 50,
    },
    subscription_status: 'suspended',
    trial_ends_at: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
    subscription_ends_at: null,
    created_at: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString(),
  },
];

export const mockZones: ServiceZone[] = [
  { id: 'z-001', vendor_id: VENDOR_ID, zone_name: 'مدينة نصر', is_active: true, created_at: new Date().toISOString() },
  { id: 'z-002', vendor_id: VENDOR_ID, zone_name: 'مكرم عبيد', is_active: true, created_at: new Date().toISOString() },
  { id: 'z-003', vendor_id: VENDOR_ID, zone_name: 'التجمع الخامس', is_active: true, created_at: new Date().toISOString() },
  { id: 'z-004', vendor_id: VENDOR_ID, zone_name: 'مصر الجديدة', is_active: true, created_at: new Date().toISOString() },
];

// ============================================================
// Demo team accounts (dashboard login at /dashboard/login)
// ------------------------------------------------------------
// Every account below signs in with DEMO_STAFF_PASSWORD. One hash is shared by all seeded rows
// to keep startup fast (scrypt is deliberately slow); real accounts always get their own salt.
// ============================================================

export const DEMO_STAFF_PASSWORD = 'demo1234';
const demoStaffHash = hashPassword(DEMO_STAFF_PASSWORD);
export const DEMO_TRACKING_PASSWORD = '1234';
const demoTrackingHash = hashPassword(DEMO_TRACKING_PASSWORD);

function seedSupervisor(id: string, name: string, email: string, phone: string, role: Supervisor['role'], isOwner = false): Supervisor {
  return {
    id,
    vendor_id: VENDOR_ID,
    name,
    email,
    phone,
    role,
    is_active: true,
    is_owner: isOwner,
    password_hash: demoStaffHash,
    must_change_password: false,
    last_login_at: null,
    created_at: new Date().toISOString(),
  };
}

export const mockSupervisors: Supervisor[] = [
  // The company owner: full access, cannot be deactivated or removed.
  seedSupervisor('s-000', mockVendor.owner_name, mockVendor.email, mockVendor.phone, 'supervisor_full', true),
  seedSupervisor('s-001', 'محمود عبد الرازق', 'mahmoud@fastdelivery.eg', '01098765432', 'activations'),
  seedSupervisor('s-002', 'سارة حسني', 'sara@fastdelivery.eg', '01087654321', 'recruiter'),
  seedSupervisor('s-003', 'عمر خالد', 'omar@fastdelivery.eg', '01076543210', 'accounts'),
  seedSupervisor('s-004', 'هدى إبراهيم', 'hoda@fastdelivery.eg', '01065432109', 'supervisor_full'),
];

/** The seeded team as shown on the login page in demo mode (no hashes, just who signs in as what). */
export const DEMO_STAFF_ACCOUNTS = mockSupervisors.map((s) => ({ email: s.email as string, name: s.name, role: s.role, is_owner: s.is_owner }));

const firstNames = ['محمد', 'أحمد', 'علي', 'عمر', 'مصطفى', 'إبراهيم', 'يوسف', 'كريم', 'حسن', 'خالد', 'طارق', 'سيد', 'وائل', 'رامي', 'شريف', 'عادل', 'باسم', 'هشام', 'نادر', 'فادي'];
const lastNames = ['السيد', 'عبد الله', 'محمود', 'فتحي', 'سليمان', 'النجار', 'الدسوقي', 'شعبان', 'الديب', 'عثمان'];
const vehicleTypes: VehicleType[] = ['motorcycle', 'scooter', 'bicycle'];
/** Birth registration governorates, weighted toward Greater Cairo (the demo company's area). */
const birthGovernorates = ['01', '01', '01', '21', '21', '14', '12', '13', '16', '17', '24', '25'];

const DAY = 24 * 60 * 60 * 1000;

function randomPick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** A synthetic, structurally valid national ID (not a real person): century, birth date, governorate, sequence, gender, check digit. */
function makeNationalId(birthDate: string, governorateCode: string): string {
  const [year, month, day] = birthDate.split('-');
  const century = Number(year) >= 2000 ? '3' : '2';
  const sequence = String(randomInt(0, 999)).padStart(3, '0');
  const genderDigit = randomPick([1, 3, 5, 7, 9]); // every demo first name is male
  const first13 = `${century}${year.slice(2)}${month}${day}${governorateCode}${sequence}${genderDigit}`;
  return `${first13}${nationalIdCheckDigit(first13)}`;
}

function sampleDocument(uploadedAt: number, extra: Partial<ApplicantDocument> = {}): ApplicantDocument {
  return {
    file_id: null,
    mime_type: 'image/jpeg',
    size_bytes: null,
    original_name: null,
    uploaded_at: new Date(Math.min(uploadedAt, Date.now())).toISOString(),
    uploaded_by: 'applicant',
    expires_on: null,
    issued_on: null,
    ...extra,
  };
}

interface SeedPlan {
  status: ApplicantStatus;
  vehicle?: VehicleType;
  /** Days from today; negative = already expired. */
  licenseExpiresInDays?: number;
}

/** What each stage has typically collected, so the board shows every document state. */
function seedDocuments(plan: SeedPlan, vehicle: VehicleType, createdAt: number): ApplicantDocuments {
  const documents: ApplicantDocuments = {
    national_id_front: sampleDocument(createdAt + 5 * 60 * 1000),
    national_id_back: sampleDocument(createdAt + 6 * 60 * 1000),
  };
  const later = plan.status === 'onboarding' || plan.status === 'activated';
  const uploadedLater = createdAt + randomInt(1, 3) * DAY;

  if (later || (plan.status === 'screening' && Math.random() < 0.5)) {
    documents.criminal_record = sampleDocument(uploadedLater, {
      issued_on: isoDay(uploadedLater - randomInt(3, 25) * DAY),
    });
  }
  if (later && vehicle !== 'bicycle') {
    const expiresIn = plan.licenseExpiresInDays ?? randomInt(120, 900);
    documents.driving_license = sampleDocument(uploadedLater, { expires_on: isoDay(Date.now() + expiresIn * DAY) });
  }
  return documents;
}

// ============================================================
// Projects and branches: Amazon Now with two branches on different pay terms
// ============================================================

const AMAZON_TERMS: PayTerms = {
  daily_piasters: 10_000,
  day_order_piasters: 5_000,
  night_enabled: true,
  night_order_piasters: 7_000,
  day_window_start: '08:00',
  day_window_end: '20:00',
};

const seededAt = new Date(Date.now() - 30 * DAY).toISOString();

export const mockProjects: Project[] = [
  {
    id: 'pr-001',
    vendor_id: VENDOR_ID,
    name: 'Amazon Now',
    client_name: 'أمازون',
    default_terms: AMAZON_TERMS,
    is_active: true,
    created_at: seededAt,
    updated_at: seededAt,
  },
];

export const mockBranches: Branch[] = [
  {
    id: 'br-001',
    project_id: 'pr-001',
    name: 'مدينة نصر',
    zone_id: 'z-001',
    terms_override: null,
    is_active: true,
    created_at: seededAt,
    updated_at: seededAt,
  },
  {
    id: 'br-002',
    project_id: 'pr-001',
    name: 'التجمع الخامس',
    zone_id: 'z-003',
    // Commission only, higher per order, no separate night rate.
    terms_override: {
      daily_piasters: 0,
      day_order_piasters: 6_500,
      night_enabled: false,
      night_order_piasters: 0,
      day_window_start: '08:00',
      day_window_end: '20:00',
    },
    is_active: true,
    created_at: seededAt,
    updated_at: seededAt,
  },
];

export const mockServices: OptionalService[] = [
  {
    id: 'svc-001',
    vendor_id: VENDOR_ID,
    name: 'تأمين صحي',
    description: 'تغطية طبية خاصة للمندوب، تُخصم أسبوعيًا من المرتب.',
    weekly_fee_piasters: 5_000,
    is_active: true,
    created_at: seededAt,
    updated_at: seededAt,
  },
  {
    id: 'svc-002',
    vendor_id: VENDOR_ID,
    name: 'صندوق الطوارئ',
    description: 'ادخار أسبوعي يُصرف للمندوب في حالات الطوارئ.',
    weekly_fee_piasters: 2_500,
    is_active: true,
    created_at: seededAt,
    updated_at: seededAt,
  },
];

/** Demo portal account: username "amz1014", password "demo1234". Hashing runs once per process at seed time. */
export const DEMO_PORTAL_USERNAME = 'amz1014';
export const DEMO_PORTAL_PASSWORD = 'demo1234';
const demoPortalHash = hashPassword(DEMO_PORTAL_PASSWORD);

function makeApplicant(index: number, plan: SeedPlan): Applicant {
  const name = `${randomPick(firstNames)} ${randomPick(lastNames)}`;
  const zone = randomPick(mockZones);
  const vehicle = plan.vehicle ?? randomPick(vehicleTypes);
  const createdAt = Date.now() - randomInt(1, 20) * DAY;
  const birthDate = isoDay(Date.now() - randomInt(19 * 365, 42 * 365) * DAY);
  const nationalId = makeNationalId(birthDate, randomPick(birthGovernorates));
  const parsed = parseNationalId(nationalId);
  if (!parsed.ok) throw new Error(`seed national ID is invalid: ${parsed.error}`);
  const activated = plan.status === 'activated';
  // Activated couriers work for Amazon Now in the branch of their zone (Nasr City or 5th Settlement).
  const branch = activated ? (mockBranches.find((b) => b.zone_id === zone.id) ?? mockBranches[index % 2]) : null;
  const isDemoPortalUser = index === 14;

  return {
    id: `a-${String(index).padStart(3, '0')}`,
    vendor_id: VENDOR_ID,
    application_code: `#AMZ-${1000 + index}`,
    full_name: name,
    phone: `010${randomInt(10000000, 99999999)}`,
    // Demo only: plain text so seeded applicants can sign in to the tracking portal with "1234".
    password_hash: demoTrackingHash,
    national_id: nationalId,
    birth_date: parsed.id.birthDate,
    gender: parsed.id.gender,
    governorate_code: parsed.id.governorateCode,
    vehicle_type: vehicle,
    zone_id: zone.id,
    assigned_supervisor_id: plan.status !== 'new' ? randomPick(mockSupervisors.filter((s) => !s.is_owner)).id : null,
    status: plan.status,
    documents: seedDocuments(plan, vehicle, createdAt),
    project_id: branch ? branch.project_id : null,
    branch_id: branch ? branch.id : null,
    payout_method: activated ? (index % 2 === 0 ? 'vodafone_cash' : 'instapay') : null,
    payout_account: activated ? (index % 2 === 0 ? `010${randomInt(10000000, 99999999)}` : `rider${index}@instapay`) : null,
    portal_username: isDemoPortalUser ? DEMO_PORTAL_USERNAME : null,
    portal_password_hash: isDemoPortalUser ? demoPortalHash : null,
    portal_must_change_password: false,
    portal_last_login_at: null,
    created_at: new Date(createdAt).toISOString(),
    updated_at: new Date(Math.min(Date.now(), createdAt + randomInt(0, 3) * DAY)).toISOString(),
  };
}

// 18 applicants across every stage, including a license expiring soon and an expired one.
const seedPlans: SeedPlan[] = [
  { status: 'new' }, { status: 'new' }, { status: 'new' }, { status: 'new' },
  { status: 'screening' }, { status: 'screening' }, { status: 'screening' },
  { status: 'documents_pending' }, { status: 'documents_pending' }, { status: 'documents_pending' },
  { status: 'onboarding' }, { status: 'onboarding' }, { status: 'onboarding' },
  { status: 'activated', vehicle: 'motorcycle', licenseExpiresInDays: 12 },
  { status: 'activated', vehicle: 'scooter', licenseExpiresInDays: -6 },
  { status: 'activated' }, { status: 'activated' },
  { status: 'rejected' },
];

export const mockApplicants: Applicant[] = seedPlans.map((plan, i) => makeApplicant(i + 1, plan));

export const mockNotes: ApplicantNote[] = [
  {
    id: 'n-001',
    applicant_id: mockApplicants[13]?.id ?? 'a-014',
    author_type: 'supervisor',
    author_id: 's-001',
    author_name: 'محمود عبد الرازق',
    message: 'تم التحقق من جميع المستندات، المتقدم جاهز لبدء العمل.',
    is_public_to_applicant: true,
    created_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'n-002',
    applicant_id: mockApplicants[13]?.id ?? 'a-014',
    author_type: 'vendor',
    author_id: VENDOR_ID,
    author_name: 'أحمد الجوهري',
    message: 'ملاحظة داخلية: أداء ممتاز في المقابلة.',
    is_public_to_applicant: false,
    created_at: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
  },
];

// ============================================================
// Payroll: two past weeks for every activated courier (the older one paid, the last one published)
// ============================================================

const thisWeek = weekStartOf(cairoToday());
const lastWeek = addDays(thisWeek, -7);
const twoWeeksAgo = addDays(thisWeek, -14);

/** The demo portal user subscribed to health insurance from last week. */
export const mockSubscriptions: ServiceSubscription[] = [
  {
    id: 'sub-001',
    applicant_id: 'a-014',
    service_id: 'svc-001',
    started_week: lastWeek,
    ended_week: null,
    created_at: new Date(Date.now() - 8 * DAY).toISOString(),
  },
];

function seedPayslip(applicant: Applicant, weekStart: string, status: 'published' | 'paid', seed: number): Payslip {
  const branch = mockBranches.find((b) => b.id === applicant.branch_id)!;
  const project = mockProjects.find((p) => p.id === branch.project_id)!;
  const terms = branch.terms_override ?? project.default_terms;
  const range = weekRange(weekStart);
  // A realistic week: Friday off, one random extra day off; 9-16 orders on the others, some at night.
  const dayOff = 1 + ((seed * 7 + 3) % 6);
  const days = range.dates
    .map((date, index) => {
      if (index === 5 || index === dayOff) return null;
      const dayOrders = 9 + ((seed * 13 + index * 5) % 8);
      const nightOrders = terms.night_enabled ? (seed + index) % 5 : 0;
      return { date, day_orders: dayOrders, night_orders: nightOrders };
    })
    .filter((day): day is NonNullable<typeof day> => day !== null);
  const extras = {
    ...EMPTY_EXTRAS,
    tips_piasters: ((seed * 37) % 6) * 500,
    distance_piasters: 10_000 + ((seed * 11) % 5) * 1_200,
    client_bonus_piasters: seed % 3 === 0 ? 20_000 : 0,
    company_bonus_piasters: seed % 4 === 1 ? 10_000 : 0,
  };
  const fees = mockSubscriptions
    .filter((s) => s.applicant_id === applicant.id && s.started_week <= weekStart && (s.ended_week === null || s.ended_week > weekStart))
    .map((s) => {
      const service = mockServices.find((x) => x.id === s.service_id)!;
      return { service_id: service.id, label: service.name, fee_piasters: service.weekly_fee_piasters };
    });
  const result = calculatePayslip({ terms, week_start: weekStart, days, extras, service_fees: fees });
  const publishedAt = new Date(new Date(`${range.end}T18:00:00+02:00`).getTime() + DAY).toISOString();
  const paidAt = status === 'paid' ? new Date(new Date(publishedAt).getTime() + 2 * DAY).toISOString() : null;
  return {
    id: `ps-${applicant.id}-${weekStart}`,
    vendor_id: applicant.vendor_id,
    applicant_id: applicant.id,
    project_id: project.id,
    branch_id: branch.id,
    week_start: weekStart,
    terms_snapshot: terms,
    days,
    extras,
    service_fees: fees,
    result,
    status,
    payout: {
      method: applicant.payout_method,
      account: applicant.payout_account,
      reference: status === 'paid' ? `TRX${String(seed * 7919).padStart(6, '0')}` : null,
      paid_at: paidAt,
    },
    published_at: publishedAt,
    updated_after_publish_at: null,
    created_at: publishedAt,
    updated_at: paidAt ?? publishedAt,
  };
}

export const mockPayslips: Payslip[] = mockApplicants
  .filter((a) => a.status === 'activated' && a.branch_id)
  .flatMap((a, index) => [seedPayslip(a, twoWeeksAgo, 'paid', index + 1), seedPayslip(a, lastWeek, 'published', index + 5)]);

// Platform billing history, coherent with the subscriptions in mockPlatformData.ts (integer piasters).
const paymentAt = (offsetDays: number) => new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000).toISOString();
const seedPayment = (payment: Pick<PaymentLog, 'id' | 'vendor_id' | 'amount_piasters' | 'payment_method' | 'status' | 'plan_id' | 'billing_interval'> & { paidDays: number; periodDays?: [number, number]; note?: string }): PaymentLog => ({
  id: payment.id,
  vendor_id: payment.vendor_id,
  amount_piasters: payment.amount_piasters,
  payment_method: payment.payment_method,
  status: payment.status,
  paid_at: paymentAt(payment.paidDays),
  plan_id: payment.plan_id,
  billing_interval: payment.billing_interval,
  period_start: payment.periodDays ? paymentAt(payment.periodDays[0]) : null,
  period_end: payment.periodDays ? paymentAt(payment.periodDays[1]) : null,
  reference: null,
  note: payment.note ?? null,
  source: 'manual',
  external_id: null,
  recorded_by: null,
  created_at: paymentAt(payment.paidDays),
});

export const mockPayments: PaymentLog[] = [
  seedPayment({ id: 'p-001', vendor_id: 'v-002', amount_piasters: 79_920, payment_method: 'vodafone_cash', status: 'completed', plan_id: 'pl-growth', billing_interval: 'monthly', paidDays: -26, periodDays: [-26, 4] }),
  seedPayment({ id: 'p-002', vendor_id: 'v-002', amount_piasters: 79_920, payment_method: 'instapay', status: 'completed', plan_id: 'pl-growth', billing_interval: 'monthly', paidDays: -56, periodDays: [-56, -26] }),
  seedPayment({ id: 'p-003', vendor_id: 'v-003', amount_piasters: 49_900, payment_method: 'vodafone_cash', status: 'completed', plan_id: 'pl-basic', billing_interval: 'monthly', paidDays: -33, periodDays: [-33, -3] }),
  seedPayment({ id: 'p-004', vendor_id: 'v-003', amount_piasters: 49_900, payment_method: 'vodafone_cash', status: 'failed', plan_id: 'pl-basic', billing_interval: 'monthly', paidDays: -2, note: 'رصيد المحفظة غير كافٍ' }),
  seedPayment({ id: 'p-005', vendor_id: 'v-004', amount_piasters: 20_000, payment_method: 'vodafone_cash', status: 'completed', plan_id: 'pl-basic', billing_interval: 'annual', paidDays: -40 }),
];

// Display labels and colors for statuses/vehicles live in src/lib/constants.ts.
