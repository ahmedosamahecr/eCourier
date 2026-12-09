// ============================================================
// Weekly close service — the one place the close touches the database.
// ------------------------------------------------------------
// Route handlers stay thin: they authenticate, validate, and call this. Everything here runs inside
// one repository write, so the week, the close run and its lines commit together and a second close
// of the same week becomes a new version instead of overwriting the last one.
// ============================================================

import { closeWeek, nextCloseVersion, type CloseResult } from './engine.ts';
import { buildCloseInput, weekEndOf, type CloseLineRecord, type CloseRunRecord, type WeekRecord } from './records.ts';
import {
  ensureWeek,
  getAdvancesByVendor,
  getWeekByStart,
  getCloseLinesByRun,
  getCloseRunsByWeek,
  getInvoiceLinesByWeek,
  getVendorChargesByWeek,
  saveCloseRun,
  withRepositoryRead,
  withRepositoryWrite,
} from '@/lib/repository';

export interface ClosedWeek {
  run: CloseRunRecord;
  lines: CloseLineRecord[];
  result: CloseResult;
}

/**
 * Closes one week of one project: reads the week's invoice lines, vendor charges and advances,
 * runs the engine, and stores the result as the next close version. A week that does not exist yet
 * is created, because the first import of a week is what starts it.
 */
export function closeProjectWeek(vendorId: string, projectId: string, weekStart: string): Promise<ClosedWeek> {
  return withRepositoryWrite(async () => {
    const week = await ensureWeek({
      vendor_id: vendorId,
      project_id: projectId,
      week_start: weekStart,
      week_end: weekEndOf(weekStart),
    });
    const [invoiceLines, charges, advances, runs] = await Promise.all([
      getInvoiceLinesByWeek(week.id),
      getVendorChargesByWeek(week.id),
      getAdvancesByVendor(vendorId),
      getCloseRunsByWeek(week.id),
    ]);
    const result = closeWeek(buildCloseInput(week, invoiceLines, charges, advances));
    const previous = runs.reduce<CloseRunRecord | null>(
      (latest, run) => (latest === null || run.version > latest.version ? run : latest),
      null
    );
    const saved = await saveCloseRun(
      {
        vendor_id: vendorId,
        week_id: week.id,
        version: nextCloseVersion(runs.map((run) => run.version)),
        supersedes_id: previous?.id ?? null,
        state: 'closed',
        totals: result.totals,
        created_by: null,
        closed_at: new Date().toISOString(),
      },
      result.lines.map((line) => ({ ...line, week_id: week.id, vendor_id: vendorId }))
    );
    return { run: saved.run, lines: saved.lines, result };
  });
}

/** The newest stored close of a week, or null when the week has not been closed yet. */
export function readLatestClose(
  vendorId: string,
  projectId: string,
  weekStart: string
): Promise<{ run: CloseRunRecord; lines: CloseLineRecord[]; week: WeekRecord } | null> {
  return withRepositoryRead(async () => {
    const week = await getWeekByStart(vendorId, projectId, weekStart);
    if (!week) return null;
    const runs = await getCloseRunsByWeek(week.id);
    if (runs.length === 0) return null;
    const latest = runs.reduce((newest, run) => (run.version > newest.version ? run : newest), runs[0]!);
    return { run: latest, lines: await getCloseLinesByRun(latest.id), week };
  });
}
