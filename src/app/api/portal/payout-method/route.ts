import { NextRequest, NextResponse } from 'next/server';
import { addNote, updateApplicantWork } from '@/lib/repository';
import { readPayoutInput, PAYOUT_METHOD_META } from '@/lib/payroll/rules';
import { isSameOriginRequest } from '@/lib/http/request-guards';
import { fieldError, readJson } from '@/lib/http/json';
import { readPortalApplicant, toPortalApplicant } from '@/lib/portal/session';

/** PATCH /api/portal/payout-method { payout_method, payout_account } → how the courier wants to be paid. */
export async function PATCH(req: NextRequest) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: 'طلب غير مسموح' }, { status: 403 });
  const applicant = await readPortalApplicant(req);
  if (!applicant) return NextResponse.json({ error: 'انتهت جلستك. سجّل الدخول مرة أخرى.', code: 'session' }, { status: 401 });
  const read = readPayoutInput(await readJson(req));
  if (!read.ok) return fieldError(read.error);
  const updated = await updateApplicantWork(applicant.id, { payout_method: read.value.payout_method, payout_account: read.value.payout_account });
  if (!updated) return NextResponse.json({ error: 'الحساب غير موجود' }, { status: 404 });
  const label = read.value.payout_method ? PAYOUT_METHOD_META[read.value.payout_method].label : 'بدون';
  await addNote(applicant.id, 'applicant', applicant.id, applicant.full_name, `غيّر المندوب طريقة القبض من البورتال إلى ${label}.`, false);
  return NextResponse.json({ applicant: toPortalApplicant(updated) });
}
