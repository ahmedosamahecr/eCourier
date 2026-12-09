// ============================================================
// Weekly close records — pure types and mapping, no database access.
// ------------------------------------------------------------
// These are the rows of supabase/migrations/0016_weekly_close.sql as the application sees them.
// Money is integer piasters. The mapping into the engine lives here so it can be tested without a
// database (src/lib/close/__tests__/records.test.ts).
// ============================================================

import { addDays } from '../payroll/engine.ts';
import type { Advance, CloseInput, CloseLine, CloseTotals, InvoiceLine, VendorCharge } from './engine.ts';

export type WeekState = 'open' | 'imported' | 'closed';
export type CloseRunState = 'draft' | 'closed';

export interface WeekRecord {
  id: string;
  vendor_id: string;
  project_id: string;
  week_start: string;
  week_end: string;
  state: WeekState;
  created_at: string;
  updated_at: string;
}

export interface InvoiceLineRecord {
  id: string;
  week_id: string;
  /** null when the invoice's platform code matched no courier. */
  applicant_id: string | null;
  platform_code: string;
  worked_piasters: number;
  dues_piasters: number;
  allowances_piasters: number;
  bonus_piasters: number;
  vendor_percent_bp: number;
}

export interface VendorChargeRecord {
  id: string;
  week_id: string;
  applicant_id: string;
  kind: VendorCharge['kind'];
  amount_piasters: number;
  advance_id: string | null;
  note: string;
}

export interface AdvanceRecord {
  id: string;
  vendor_id: string;
  applicant_id: string;
  total_piasters: number;
  installments: number;
  start_week: string;
}

export interface CloseRunRecord {
  id: string;
  vendor_id: string;
  week_id: string;
  version: number;
  supersedes_id: string | null;
  state: CloseRunState;
  totals: CloseTotals;
  created_by: string | null;
  created_at: string;
  closed_at: string | null;
}

export interface CloseLineRecord extends CloseLine {
  id: string;
  close_run_id: string;
  week_id: string;
  vendor_id: string;
}

/** The Saturday that ends a week starting on `weekStart`. */
export function weekEndOf(weekStart: string): string {
  return addDays(weekStart, 6);
}

function toEngineLine(line: InvoiceLineRecord): InvoiceLine {
  return {
    id: line.id,
    courierId: line.applicant_id,
    platformCode: line.platform_code,
    workedPiasters: line.worked_piasters,
    duesPiasters: line.dues_piasters,
    allowancesPiasters: line.allowances_piasters,
    bonusPiasters: line.bonus_piasters,
    vendorPercentBp: line.vendor_percent_bp,
  };
}

function toEngineCharge(charge: VendorChargeRecord, weekStart: string): VendorCharge {
  return {
    id: charge.id,
    courierId: charge.applicant_id,
    weekStart,
    kind: charge.kind,
    amountPiasters: charge.amount_piasters,
    advanceId: charge.advance_id,
  };
}

function toEngineAdvance(advance: AdvanceRecord): Advance {
  return {
    id: advance.id,
    courierId: advance.applicant_id,
    totalPiasters: advance.total_piasters,
    installments: advance.installments,
    startWeek: advance.start_week,
  };
}

/**
 * Turns one week's stored rows into engine input. An advance that already has a charge row in this
 * week is not generated again, so a supervisor's explicit installment is never doubled.
 */
export function buildCloseInput(
  week: WeekRecord,
  invoiceLines: InvoiceLineRecord[],
  charges: VendorChargeRecord[],
  advances: AdvanceRecord[]
): CloseInput {
  const weekCharges = charges.filter((charge) => charge.week_id === week.id);
  const covered = new Set(weekCharges.map((charge) => charge.advance_id).filter((id): id is string => Boolean(id)));
  return {
    weekStart: week.week_start,
    invoiceLines: invoiceLines.filter((line) => line.week_id === week.id).map(toEngineLine),
    charges: weekCharges.map((charge) => toEngineCharge(charge, week.week_start)),
    advances: advances.filter((advance) => advance.vendor_id === week.vendor_id && !covered.has(advance.id)).map(toEngineAdvance),
  };
}
