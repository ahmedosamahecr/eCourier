import { NextRequest, NextResponse } from 'next/server';
import { getApplicantById, getApplicantsByVendor, updateApplicantStatus, withRepositoryWrite, withoutCredentials } from '@/lib/repository';
import { PIPELINE_ORDER } from '@/lib/constants';
import { badRequest, forbidden, notFound, readJson } from '@/lib/http/json';
import { requireStaffApplicant } from '@/lib/staff/session';
import type { ApplicantStatus } from '@/types';
import { getTenantEntitlements, planLimitResponse } from '@/lib/platform/entitlements-server';

const FINAL_STAGES: ApplicantStatus[] = ['activated', 'rejected'];

/**
 * PATCH /api/applicants/[id]/status { status } — moves an applicant between stages
 * (applicants.manage). Entering or leaving `activated` / `rejected` is a decision and needs
 * applicants.decide as well.
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireStaffApplicant(req, 'applicants.manage', params.id);
  if (!auth.ok) return auth.response;
  const { applicant, session } = auth;

  const body = (await readJson(req)) as { status?: unknown } | null;
  const status = body?.status as ApplicantStatus | undefined;
  if (!status || !PIPELINE_ORDER.includes(status)) return badRequest('مرحلة غير معروفة');

  const isDecision = FINAL_STAGES.includes(status) || FINAL_STAGES.includes(applicant.status);
  if (isDecision && !session.permissions.has('applicants.decide')) return forbidden('التفعيل والرفض من صلاحية مسؤول التفعيلات');
  if (status === 'activated' && applicant.status !== 'activated') {
    return withRepositoryWrite(async () => {
      const current = await getApplicantById(applicant.id);
      if (!current || current.vendor_id !== session.vendor.id) return notFound('المتقدم غير موجود');
      if (current.status === 'activated') return NextResponse.json(withoutCredentials(current));
      const applicants = await getApplicantsByVendor(session.vendor.id);
      const entitlements = await getTenantEntitlements(session.vendor.id);
      if (!entitlements.allows('max_active_couriers', applicants.filter((item) => item.status === 'activated').length)) return planLimitResponse('max_active_couriers');
      const updated = await updateApplicantStatus(current.id, status);
      return updated ? NextResponse.json(withoutCredentials(updated)) : notFound('المتقدم غير موجود');
    });
  }

  const updated = await updateApplicantStatus(applicant.id, status);
  if (!updated) return notFound('المتقدم غير موجود');
  return NextResponse.json(withoutCredentials(updated));
}
