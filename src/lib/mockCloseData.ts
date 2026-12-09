// ============================================================
// Demo rows for the weekly close (mock data source only).
// ------------------------------------------------------------
// One week of the demo company's Amazon Now project: three couriers, one invoice line whose platform
// code matches nobody, one one-off deduction, and one advance split over three weeks. Enough to see
// the close end to end without a database.
// ============================================================

import { mockApplicants } from './mockData';
import { addDays, weekStartOf } from './payroll/engine';
import { cairoToday } from './egypt/national-id';
import type { AdvanceRecord, InvoiceLineRecord, VendorChargeRecord, WeekRecord } from './close/records.ts';

const VENDOR_ID = 'v-001';
const PROJECT_ID = 'pr-001';
const WEEK_START = weekStartOf(cairoToday());
const SEEDED_AT = new Date().toISOString();

export const mockWeeks: WeekRecord[] = [
  {
    id: 'wk-001',
    vendor_id: VENDOR_ID,
    project_id: PROJECT_ID,
    week_start: WEEK_START,
    week_end: addDays(WEEK_START, 6),
    state: 'open',
    created_at: SEEDED_AT,
    updated_at: SEEDED_AT,
  },
];

const couriers = mockApplicants.filter((applicant) => applicant.vendor_id === VENDOR_ID && applicant.status === 'activated').slice(0, 3);

const INVOICE_ROWS: Array<{ worked: number; dues: number; allowances: number; bonus: number }> = [
  { worked: 420_000, dues: 12_000, allowances: 18_000, bonus: 25_000 },
  { worked: 385_000, dues: 9_000, allowances: 15_000, bonus: 20_000 },
  { worked: 350_000, dues: 7_500, allowances: 12_000, bonus: 18_000 },
];

export const mockInvoiceLines: InvoiceLineRecord[] = [
  ...couriers.map((courier, index) => {
    const row = INVOICE_ROWS[index] ?? INVOICE_ROWS[0]!;
    return {
      id: `il-${String(index + 1).padStart(3, '0')}`,
      week_id: 'wk-001',
      applicant_id: courier.id,
      platform_code: courier.application_code.replace(/^#/, ''),
      worked_piasters: row.worked,
      dues_piasters: row.dues,
      allowances_piasters: row.allowances,
      bonus_piasters: row.bonus,
      vendor_percent_bp: 1250,
    };
  }),
  // A line the import could not match: kept and surfaced, never dropped.
  {
    id: 'il-900',
    week_id: 'wk-001',
    applicant_id: null,
    platform_code: 'AMZ-8871',
    worked_piasters: 210_000,
    dues_piasters: 0,
    allowances_piasters: 5_000,
    bonus_piasters: 0,
    vendor_percent_bp: 1250,
  },
];

export const mockVendorCharges: VendorChargeRecord[] = couriers[0]
  ? [
      {
        id: 'vc-001',
        week_id: 'wk-001',
        applicant_id: couriers[0].id,
        kind: 'one_off_deduction',
        amount_piasters: 25_000,
        advance_id: null,
        note: 'عهدة لم تُرجع',
      },
    ]
  : [];

export const mockAdvances: AdvanceRecord[] = couriers[1]
  ? [
      {
        id: 'adv-001',
        vendor_id: VENDOR_ID,
        applicant_id: couriers[1].id,
        total_piasters: 150_000,
        installments: 3,
        start_week: WEEK_START,
      },
    ]
  : [];
