import { NextRequest, NextResponse } from 'next/server';
import { updateApplicantStatus, withoutCredentials } from '@/lib/repository';
import { PIPELINE_ORDER } from '@/lib/constants';
import { badRequest, forbidden, notFound, readJson } from '@/lib/http/json';
import { requireStaffApplicant } from '@/lib/staff/session';
import type { ApplicantStatus } from '@/types';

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

  const updated = await updateApplicantStatus(applicant.id, status);
  if (!updated) return notFound('المتقدم غير موجود');
  return NextResponse.json(withoutCredentials(updated));
}
