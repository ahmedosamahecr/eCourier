import { NextRequest, NextResponse } from 'next/server';
import { readWeekStart } from '@/lib/payroll/rules';
import { loadWeek } from '@/lib/payroll/service';
import { fieldError } from '@/lib/http/json';
import { requireStaff } from '@/lib/staff/session';

/**
 * GET /api/payroll/weeks/[weekStart] (payroll.read) → everything the payroll page needs for one week
 * of the signed-in member's company: the activated couriers, the week's payslips, the projects and
 * branches, and each courier's service fees for the week. Any vendorId in the query is ignored.
 */
export async function GET(req: NextRequest, { params }: { params: { weekStart: string } }) {
  const auth = await requireStaff(req, 'payroll.read', { entitlements: ['payroll'] });
  if (!auth.ok) return auth.response;
  const week = readWeekStart(params.weekStart);
  if (!week.ok) return fieldError(week.error);
  return NextResponse.json(await loadWeek(auth.session.vendor.id, week.value), { headers: { 'Cache-Control': 'no-store' } });
}
