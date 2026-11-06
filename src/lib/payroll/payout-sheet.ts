import type { PayoutMethod } from './rules.ts';
import { PAYOUT_METHOD_META } from './rules.ts';
import { formatPiastersFigure } from '../money.ts';

/**
 * The payout sheet the team hands to whoever sends the money: one row per courier, grouped by
 * payout method, as CSV (UTF-8 with a BOM so Excel opens Arabic text correctly).
 * No imports from the app: runnable under `node --test`.
 */

export interface PayoutRow {
  courier_name: string;
  application_code: string;
  phone: string;
  branch: string;
  method: PayoutMethod | null;
  account: string | null;
  net_piasters: number;
  status: string;
}

export const PAYOUT_SHEET_COLUMNS = ['طريقة القبض', 'المندوب', 'كود التقديم', 'الموبايل', 'الفرع', 'الحساب', 'الصافي (ج.م)', 'الحالة'] as const;

const METHOD_ORDER: (PayoutMethod | null)[] = ['vodafone_cash', 'instapay', 'bank', 'cash', null];

/** Rows sorted by method (wallets first, cash last, unknown at the end) then by name. */
export function groupByMethod(rows: readonly PayoutRow[]): PayoutRow[] {
  return [...rows].sort((a, b) => {
    const order = METHOD_ORDER.indexOf(a.method) - METHOD_ORDER.indexOf(b.method);
    return order !== 0 ? order : a.courier_name.localeCompare(b.courier_name, 'ar');
  });
}

/** Totals per method, in the same order as the sheet. */
export function totalsByMethod(rows: readonly PayoutRow[]): { method: PayoutMethod | null; label: string; count: number; net_piasters: number }[] {
  const totals = new Map<PayoutMethod | null, { count: number; net: number }>();
  for (const row of rows) {
    const current = totals.get(row.method) ?? { count: 0, net: 0 };
    totals.set(row.method, { count: current.count + 1, net: current.net + row.net_piasters });
  }
  return METHOD_ORDER.filter((method) => totals.has(method)).map((method) => ({
    method,
    label: method ? PAYOUT_METHOD_META[method].label : 'بدون طريقة قبض',
    count: totals.get(method)!.count,
    net_piasters: totals.get(method)!.net,
  }));
}

function csvCell(value: string): string {
  // Quote when the cell has a comma, a quote or a line break; double the quotes inside.
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** The CSV text (with BOM). Amounts are plain pounds without grouping, so spreadsheets read them as numbers. */
export function payoutSheetCsv(rows: readonly PayoutRow[]): string {
  const lines = [PAYOUT_SHEET_COLUMNS.join(',')];
  for (const row of groupByMethod(rows)) {
    lines.push(
      [
        row.method ? PAYOUT_METHOD_META[row.method].label : 'بدون طريقة قبض',
        row.courier_name,
        row.application_code,
        row.phone,
        row.branch,
        row.account ?? '',
        formatPiastersFigure(row.net_piasters).replace(/,/g, ''),
        row.status,
      ]
        .map(csvCell)
        .join(',')
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
