import { NextRequest, NextResponse } from 'next/server';
import { deleteDraftPayslip, getApplicantById, getPayslipById, markPayslipPaid, publishPayslip, reopenPayslip, reopenToDraft } from '@/lib/repository';
import { isPayoutMethod, PAYOUT_METHOD_META } from '@/lib/payroll/rules';
import { weekLabel } from '@/lib/payroll/engine';
import { notePayroll } from '@/lib/payroll/service';
import { badRequest, conflict, notFound, readJson } from '@/lib/http/json';
import { requireStaff, type StaffSession } from '@/lib/staff/session';
import type { Applicant, Payslip } from '@/types';

/** The payslip and its courier, when both belong to the caller's company; otherwise null (404). */
async function ownPayslip(session: StaffSession, id: string): Promise<{ payslip: Payslip; applicant: Applicant } | null> {
  const payslip = await getPayslipById(id);
  if (!payslip || payslip.vendor_id !== session.vendor.id) return null;
  const applicant = await getApplicantById(payslip.applicant_id);
  if (!applicant || applicant.vendor_id !== session.vendor.id) return null;
  return { payslip, applicant };
}

/**
 * PATCH /api/payroll/payslips/[id]/status (payroll.write)
 *  { action: "publish" }                              draft → published (the courier sees it)
 *  { action: "pay", method?, account?, reference? }   published → paid (needs a payout method)
 *  { action: "reopen", reason }                       paid → published (reason noted on the file)
 *  { action: "unpublish" }                            published → draft (hidden again)
 * DELETE removes a draft.
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireStaff(req, 'payroll.write', { entitlements: ['payroll'] });
  if (!auth.ok) return auth.response;
  const own = await ownPayslip(auth.session, params.id);
  if (!own) return notFound('التقفيلة غير موجودة');
  const { payslip, applicant } = own;
  const body = await readJson(req);
  const record = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
  const week = weekLabel(payslip.week_start);

  switch (record.action) {
    case 'publish': {
      if (payslip.status === 'paid') return conflict('التقفيلة مدفوعة بالفعل');
      if (payslip.result.exceptions.includes('MISSING_TERMS')) return conflict('لا يمكن نشر تقفيلة بدون شروط محاسبة');
      const updated = await publishPayslip(payslip.id);
      await notePayroll(applicant, payslip.status === 'published' ? `تم إعادة نشر تقفيلة ${week}.` : `تم نشر تقفيلة ${week} للمندوب.`);
      return NextResponse.json({ payslip: updated });
    }
    case 'unpublish': {
      if (payslip.status !== 'published') return conflict('التقفيلة ليست منشورة');
      const updated = await reopenToDraft(payslip.id);
      await notePayroll(applicant, `تم إخفاء تقفيلة ${week} عن المندوب (رجعت مسودة).`);
      return NextResponse.json({ payslip: updated });
    }
    case 'pay': {
      if (payslip.status === 'paid') return conflict('التقفيلة مدفوعة بالفعل');
      if (payslip.status !== 'published') return conflict('انشر التقفيلة أولًا ثم سجّل الدفع');
      const method = record.method ?? payslip.payout.method ?? applicant.payout_method;
      if (!isPayoutMethod(method)) return badRequest('حدد طريقة القبض قبل تسجيل الدفع', { field: 'method' });
      const meta = PAYOUT_METHOD_META[method];
      const rawAccount = typeof record.account === 'string' ? record.account.trim() : payslip.payout.account ?? applicant.payout_account;
      const account = meta.accountLabel ? rawAccount || null : null;
      if (meta.accountLabel && !account) return badRequest(`اكتب ${meta.accountLabel}`, { field: 'account' });
      const reference = typeof record.reference === 'string' && record.reference.trim() ? record.reference.trim().slice(0, 80) : null;
      const updated = await markPayslipPaid(payslip.id, { method, account, reference });
      await notePayroll(applicant, `تم تسجيل دفع تقفيلة ${week} عبر ${meta.label}${reference ? ` (مرجع ${reference})` : ''}.`);
      return NextResponse.json({ payslip: updated });
    }
    case 'reopen': {
      if (payslip.status !== 'paid') return conflict('التقفيلة ليست مدفوعة');
      const reason = typeof record.reason === 'string' ? record.reason.trim() : '';
      if (reason.length < 3) return badRequest('اكتب سبب إعادة الفتح', { field: 'reason' });
      const updated = await reopenPayslip(payslip.id);
      await notePayroll(applicant, `تمت إعادة فتح تقفيلة ${week} بعد دفعها. السبب: ${reason.slice(0, 200)}`);
      return NextResponse.json({ payslip: updated });
    }
    default:
      return badRequest('إجراء غير معروف');
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireStaff(req, 'payroll.write', { entitlements: ['payroll'] });
  if (!auth.ok) return auth.response;
  const own = await ownPayslip(auth.session, params.id);
  if (!own) return notFound('التقفيلة غير موجودة');
  const { payslip } = own;
  if (payslip.status !== 'draft') return conflict('يمكن حذف المسودات فقط');
  await deleteDraftPayslip(payslip.id);
  return NextResponse.json({ ok: true });
}
