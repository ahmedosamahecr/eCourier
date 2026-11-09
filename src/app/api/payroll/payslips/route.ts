import { NextRequest, NextResponse } from 'next/server';
import { getApplicantById, getPayslipsByApplicant } from '@/lib/repository';
import { readPayslipWeekInput } from '@/lib/payroll/rules';
import { notePayroll, saveWeek } from '@/lib/payroll/service';
import { weekDatesLabel, weekLabel } from '@/lib/payroll/engine';
import { badRequest, fieldError, notFound, readJson } from '@/lib/http/json';
import { requireStaff, requireStaffApplicant } from '@/lib/staff/session';

/** GET /api/payroll/payslips?applicantId=… (payroll.read) → { payslips } newest first */
export async function GET(req: NextRequest) {
  const applicantId = req.nextUrl.searchParams.get('applicantId');
  if (!applicantId) return badRequest('applicantId مطلوب');
  const auth = await requireStaffApplicant(req, 'payroll.read', applicantId, { entitlements: ['payroll'] });
  if (!auth.ok) return auth.response;
  return NextResponse.json({ payslips: await getPayslipsByApplicant(auth.applicant.id) });
}

/**
 * PUT /api/payroll/payslips (payroll.write) — saves one courier's week (creates the payslip or
 * recalculates it).
 * Body: { applicant_id, week_start, days: [{ date, day_orders, night_orders }], extras, refresh_terms? }
 * This is also the shape a spreadsheet import will produce, one call per courier.
 */
export async function PUT(req: NextRequest) {
  const auth = await requireStaff(req, 'payroll.write', { entitlements: ['payroll'] });
  if (!auth.ok) return auth.response;
  const body = await readJson(req);
  const read = readPayslipWeekInput(body);
  if (!read.ok) return fieldError(read.error);
  const applicant = await getApplicantById(read.value.applicant_id);
  if (!applicant || applicant.vendor_id !== auth.session.vendor.id) return notFound('المتقدم غير موجود');
  const refreshTerms = typeof body === 'object' && body !== null && (body as { refresh_terms?: unknown }).refresh_terms === true;

  const outcome = await saveWeek(applicant, read.value, { refreshTerms });
  if (!outcome.ok) return NextResponse.json({ error: outcome.error, field: outcome.field }, { status: outcome.status });
  if (outcome.created) {
    await notePayroll(applicant, `تم إنشاء تقفيلة ${weekLabel(read.value.week_start)} (${weekDatesLabel(read.value.week_start)}).`);
  } else if (outcome.payslip.status === 'published') {
    await notePayroll(applicant, `تم تعديل تقفيلة ${weekLabel(read.value.week_start)} بعد نشرها.`);
  }
  return NextResponse.json({ payslip: outcome.payslip }, { status: outcome.created ? 201 : 200 });
}
