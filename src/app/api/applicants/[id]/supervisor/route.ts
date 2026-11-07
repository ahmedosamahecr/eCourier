import { NextRequest, NextResponse } from 'next/server';
import { assignSupervisor, getSupervisorById, withoutCredentials } from '@/lib/repository';
import { badRequest, notFound, readJson } from '@/lib/http/json';
import { requireStaffApplicant } from '@/lib/staff/session';

/**
 * PATCH /api/applicants/[id]/supervisor { supervisorId | null } (applicants.manage). The assigned
 * member must be an active member of the same company.
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireStaffApplicant(req, 'applicants.manage', params.id);
  if (!auth.ok) return auth.response;

  const body = (await readJson(req)) as { supervisorId?: unknown } | null;
  const supervisorId = typeof body?.supervisorId === 'string' && body.supervisorId ? body.supervisorId : null;
  if (supervisorId) {
    const member = await getSupervisorById(supervisorId);
    if (!member || member.vendor_id !== auth.session.vendor.id) return badRequest('المشرف غير موجود');
    if (!member.is_active) return badRequest('هذا الحساب معطَّل؛ اختر مشرفًا نشطًا');
  }

  const updated = await assignSupervisor(auth.applicant.id, supervisorId);
  if (!updated) return notFound('المتقدم غير موجود');
  return NextResponse.json(withoutCredentials(updated));
}
