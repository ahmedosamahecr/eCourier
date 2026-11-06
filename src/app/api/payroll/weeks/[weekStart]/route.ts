import { NextRequest, NextResponse } from 'next/server';
import { readWeekStart } from '@/lib/payroll/rules';
import { loadWeek } from '@/lib/payroll/service';
import { fieldError, badRequest } from '@/lib/http/json';

/**
 * GET /api/payroll/weeks/[weekStart]?vendorId=… → everything the payroll page needs for one week:
 * the activated couriers, the week's payslips, the projects and branches, and each courier's
 * service fees for the week.
 */
export async function GET(req: NextRequest, { params }: { params: { weekStart: string } }) {
  const vendorId = req.nextUrl.searchParams.get('vendorId');
  if (!vendorId) return badRequest('vendorId مطلوب');
  const week = readWeekStart(params.weekStart);
  if (!week.ok) return fieldError(week.error);
  return NextResponse.json(await loadWeek(vendorId, week.value), { headers: { 'Cache-Control': 'no-store' } });
}
