// ============================================================
// Weekly close engine — pure functions, no imports.
// ------------------------------------------------------------
// Implements the close agreed in docs/planning/03-mvp-scope.md and modelled in
// docs/planning/04-data-model.md: one week per courier, built from two sources.
//
//   1. the Amazon invoice line, read as it arrives and never edited;
//   2. vendor charges a supervisor typed — a one-off deduction, or an installment of an advance.
//
// net = invoice total − vendor charges that land in that week.
//
// Money is integer piasters everywhere (100 = 1 EGP), the same unit as src/lib/money.ts and the
// 0003/0016 migrations. Every function is deterministic and never mutates its input, so a week can
// be recomputed and compared with the stored snapshot.
//
// Run with: node --test "src/**/__tests__/*.test.ts"
// ============================================================

export type Piasters = number;

export interface InvoiceLine {
  id: string;
  /** null when the invoice's platform code matched no courier: surfaced, never dropped. */
  courierId: string | null;
  platformCode: string;
  workedPiasters: Piasters;
  duesPiasters: Piasters;
  allowancesPiasters: Piasters;
  bonusPiasters: Piasters;
  /** Vendor profit percentage in basis points: 1250 = 12.50%. */
  vendorPercentBp: number;
}

export type VendorChargeKind = 'one_off_deduction' | 'advance_installment';

export interface VendorCharge {
  id: string;
  courierId: string;
  /** Sunday of the week this charge lands in, as YYYY-MM-DD. */
  weekStart: string;
  kind: VendorChargeKind;
  /** Positive amount removed from that week's net. */
  amountPiasters: Piasters;
  advanceId?: string | null;
}

export interface Advance {
  id: string;
  courierId: string;
  totalPiasters: Piasters;
  installments: number;
  /** Sunday of the first week the advance is charged in, as YYYY-MM-DD. */
  startWeek: string;
}

export interface CloseLine {
  courierId: string | null;
  invoiceLineId: string | null;
  platformCode: string;
  invoiceTotalPiasters: Piasters;
  chargesTotalPiasters: Piasters;
  netPiasters: Piasters;
  vendorPercentBp: number;
  vendorSharePiasters: Piasters;
  chargeIds: string[];
  issues: string[];
}

export interface CloseTotals {
  invoiceTotalPiasters: Piasters;
  chargesTotalPiasters: Piasters;
  netPiasters: Piasters;
  vendorSharePiasters: Piasters;
  lineCount: number;
  issueCount: number;
}

export interface CloseResult {
  weekStart: string;
  lines: CloseLine[];
  /** Problems that belong to the week rather than to one line, e.g. a charge with no invoice. */
  issues: string[];
  totals: CloseTotals;
}

export interface CloseInput {
  weekStart: string;
  invoiceLines: InvoiceLine[];
  /** Charges already assigned to a week. Charges for other weeks are ignored and reported. */
  charges: VendorCharge[];
  /** Optional: advances whose installments should be generated for this week. */
  advances?: Advance[];
}

export const DAY_MS = 24 * 60 * 60 * 1000;

/** Parses YYYY-MM-DD as a UTC calendar date; throws on anything else. */
export function parseDay(day: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error(`Invalid date: ${day}`);
  const ms = Date.parse(`${day}T00:00:00Z`);
  if (Number.isNaN(ms)) throw new Error(`Invalid date: ${day}`);
  return ms;
}

export function formatDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** True when the date is a Sunday, the first day of a week in this model. */
export function isWeekStart(day: string): boolean {
  return new Date(parseDay(day)).getUTCDay() === 0;
}

export function addWeeks(weekStart: string, weeks: number): string {
  return formatDay(parseDay(weekStart) + weeks * 7 * DAY_MS);
}

function assertAmount(name: string, value: number): void {
  if (!Number.isInteger(value)) throw new Error(`${name} must be integer piasters, got ${value}`);
  if (value < 0) throw new Error(`${name} cannot be negative, got ${value}`);
}

/** What the invoice pays for one courier's week: worked amount plus dues, allowances and bonus. */
export function invoiceTotal(line: InvoiceLine): Piasters {
  assertAmount('workedPiasters', line.workedPiasters);
  assertAmount('duesPiasters', line.duesPiasters);
  assertAmount('allowancesPiasters', line.allowancesPiasters);
  assertAmount('bonusPiasters', line.bonusPiasters);
  return line.workedPiasters + line.duesPiasters + line.allowancesPiasters + line.bonusPiasters;
}

/** The vendor percentage carried through the close, rounded to whole piasters. */
export function vendorShare(invoiceTotalPiasters: Piasters, vendorPercentBp: number): Piasters {
  assertAmount('invoiceTotalPiasters', invoiceTotalPiasters);
  if (!Number.isInteger(vendorPercentBp) || vendorPercentBp < 0 || vendorPercentBp > 10000) {
    throw new Error(`vendorPercentBp must be an integer 0-10000, got ${vendorPercentBp}`);
  }
  return Math.round((invoiceTotalPiasters * vendorPercentBp) / 10000);
}

/**
 * Turns one advance into its installment charges, one per week from startWeek.
 * The schedule is the supervisor's choice, so the split is stored rather than assumed; the
 * remainder goes on the first installment so the installments always sum to the total exactly.
 */
export function scheduleAdvance(advance: Advance): VendorCharge[] {
  if (!isWeekStart(advance.startWeek)) {
    throw new Error(`Advance ${advance.id} must start on a Sunday, got ${advance.startWeek}`);
  }
  assertAmount('advance totalPiasters', advance.totalPiasters);
  if (advance.totalPiasters <= 0) throw new Error(`Advance ${advance.id} must be greater than zero`);
  if (!Number.isInteger(advance.installments) || advance.installments < 1 || advance.installments > 52) {
    throw new Error(`Advance ${advance.id} needs 1-52 installments, got ${advance.installments}`);
  }
  const base = Math.floor(advance.totalPiasters / advance.installments);
  const remainder = advance.totalPiasters - base * advance.installments;
  const charges: VendorCharge[] = [];
  for (let index = 0; index < advance.installments; index += 1) {
    const amount = base + (index === 0 ? remainder : 0);
    if (amount === 0) continue;
    charges.push({
      id: `${advance.id}#${index + 1}`,
      courierId: advance.courierId,
      weekStart: addWeeks(advance.startWeek, index),
      kind: 'advance_installment',
      amountPiasters: amount,
      advanceId: advance.id,
    });
  }
  return charges;
}

/**
 * Closes one week. Structurally invalid input throws; data problems a person has to resolve are
 * reported per line in `issues` and still counted, because a week with an unexplained courier must
 * not look complete.
 */
export function closeWeek(input: CloseInput): CloseResult {
  const { weekStart } = input;
  if (!isWeekStart(weekStart)) throw new Error(`A week starts on a Sunday, got ${weekStart}`);

  const seen = new Set<string>();
  for (const line of input.invoiceLines) {
    const key = line.courierId ?? `unmatched:${line.platformCode}`;
    if (seen.has(key)) {
      throw new Error(`Two invoice lines for ${key} in week ${weekStart}; resolve the import first`);
    }
    seen.add(key);
  }

  // Only the installment that lands in this week matters; the later ones belong to later weeks and
  // are not a problem to report here.
  const generated = (input.advances ?? [])
    .flatMap((advance) => scheduleAdvance(advance))
    .filter((charge) => charge.weekStart === weekStart);
  const chargesByCourier = new Map<string, VendorCharge[]>();
  const weekIssues: string[] = [];

  for (const charge of [...input.charges, ...generated]) {
    assertAmount(`charge ${charge.id} amountPiasters`, charge.amountPiasters);
    if (charge.weekStart !== weekStart) {
      weekIssues.push(`charge_outside_week:${charge.id}`);
      continue;
    }
    const list = chargesByCourier.get(charge.courierId) ?? [];
    if (list.some((existing) => existing.id === charge.id)) continue;
    list.push(charge);
    chargesByCourier.set(charge.courierId, list);
  }

  const lines: CloseLine[] = input.invoiceLines.map((line) => {
    const total = invoiceTotal(line);
    const charges = (line.courierId ? chargesByCourier.get(line.courierId) : undefined) ?? [];
    const chargesTotal = charges.reduce((sum, charge) => sum + charge.amountPiasters, 0);
    const issues: string[] = [];
    if (line.courierId === null) issues.push('unmatched_invoice_line');
    if (chargesTotal > total) issues.push('charges_exceed_invoice');
    return {
      courierId: line.courierId,
      invoiceLineId: line.id,
      platformCode: line.platformCode,
      invoiceTotalPiasters: total,
      chargesTotalPiasters: chargesTotal,
      netPiasters: total - chargesTotal,
      vendorPercentBp: line.vendorPercentBp,
      vendorSharePiasters: vendorShare(total, line.vendorPercentBp),
      chargeIds: charges.map((charge) => charge.id),
      issues,
    };
  });

  const invoiced = new Set(input.invoiceLines.map((line) => line.courierId));
  for (const courierId of chargesByCourier.keys()) {
    if (!invoiced.has(courierId)) weekIssues.push(`charge_without_invoice_line:${courierId}`);
  }

  lines.sort((a, b) => {
    const left = a.courierId ?? `~${a.platformCode}`;
    const right = b.courierId ?? `~${b.platformCode}`;
    return left < right ? -1 : left > right ? 1 : 0;
  });

  const totals = lines.reduce<CloseTotals>(
    (acc, line) => ({
      invoiceTotalPiasters: acc.invoiceTotalPiasters + line.invoiceTotalPiasters,
      chargesTotalPiasters: acc.chargesTotalPiasters + line.chargesTotalPiasters,
      netPiasters: acc.netPiasters + line.netPiasters,
      vendorSharePiasters: acc.vendorSharePiasters + line.vendorSharePiasters,
      lineCount: acc.lineCount + 1,
      issueCount: acc.issueCount + line.issues.length,
    }),
    {
      invoiceTotalPiasters: 0,
      chargesTotalPiasters: 0,
      netPiasters: 0,
      vendorSharePiasters: 0,
      lineCount: 0,
      issueCount: 0,
    }
  );

  return {
    weekStart,
    lines,
    issues: weekIssues,
    totals: { ...totals, issueCount: totals.issueCount + weekIssues.length },
  };
}

/** The version a new close of this week gets: reopening a closed week writes version + 1. */
export function nextCloseVersion(previousVersions: number[]): number {
  return previousVersions.reduce((max, version) => (version > max ? version : max), 0) + 1;
}
