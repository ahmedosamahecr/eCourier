import { NextRequest, NextResponse } from 'next/server';
import {
  addNote,
  getBranchById,
  getProjectById,
  getZonesByVendor,
  updateApplicantWork,
  withoutCredentials,
  type ApplicantWorkPatch,
} from '@/lib/repository';
import { PAYOUT_METHOD_META, readPayoutInput } from '@/lib/payroll/rules';
import { badRequest, fieldError, notFound, readJson } from '@/lib/http/json';
import { requireStaffApplicant } from '@/lib/staff/session';

/**
 * PATCH /api/applicants/[id]/work — the team changes a courier's zone, project/branch or payout
 * details from the applicant's file (applicants.manage). Each change leaves an internal note,
 * signed by the member who made it, so the history stays.
 * Body (all optional): { zone_id, branch_id, payout_method, payout_account }
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireStaffApplicant(req, 'applicants.manage', params.id);
  if (!auth.ok) return auth.response;
  const { applicant } = auth;
  const author = auth.session.supervisor;
  const body = await readJson(req);
  if (typeof body !== 'object' || body === null) return badRequest('طلب غير صالح');
  const record = body as Record<string, unknown>;

  const patch: ApplicantWorkPatch = {};
  const notes: string[] = [];

  if ('zone_id' in record) {
    const zoneId = record.zone_id === null || record.zone_id === '' ? null : record.zone_id;
    if (zoneId !== null && typeof zoneId !== 'string') return fieldError({ field: 'zone_id', message: 'المنطقة غير صالحة' });
    const zones = await getZonesByVendor(applicant.vendor_id);
    const zone = zoneId ? zones.find((z) => z.id === zoneId) : null;
    if (zoneId && !zone) return fieldError({ field: 'zone_id', message: 'المنطقة غير موجودة' });
    if ((applicant.zone_id ?? null) !== zoneId) {
      patch.zone_id = zoneId;
      notes.push(zone ? `تم تغيير منطقة العمل إلى «${zone.zone_name}».` : 'تمت إزالة منطقة العمل.');
    }
  }

  if ('branch_id' in record) {
    const branchId = record.branch_id === null || record.branch_id === '' ? null : record.branch_id;
    if (branchId !== null && typeof branchId !== 'string') return fieldError({ field: 'branch_id', message: 'الفرع غير صالح' });
    if (branchId) {
      const branch = await getBranchById(branchId);
      const project = branch ? await getProjectById(branch.project_id) : null;
      if (!branch || !project || project.vendor_id !== applicant.vendor_id) return fieldError({ field: 'branch_id', message: 'الفرع غير موجود' });
      if (!branch.is_active || !project.is_active) return fieldError({ field: 'branch_id', message: 'هذا الفرع مؤرشف' });
      if (applicant.branch_id !== branch.id) {
        patch.branch_id = branch.id;
        patch.project_id = project.id;
        notes.push(`تم تعيين المندوب على ${project.name} · فرع ${branch.name}.`);
      }
    } else if (applicant.branch_id) {
      patch.branch_id = null;
      patch.project_id = null;
      notes.push('تمت إزالة المندوب من مشروعه وفرعه.');
    }
  }

  if ('payout_method' in record || 'payout_account' in record) {
    const read = readPayoutInput({
      payout_method: 'payout_method' in record ? record.payout_method : applicant.payout_method,
      payout_account: 'payout_account' in record ? record.payout_account : applicant.payout_account,
    });
    if (!read.ok) return fieldError(read.error);
    if (read.value.payout_method !== applicant.payout_method || read.value.payout_account !== applicant.payout_account) {
      patch.payout_method = read.value.payout_method;
      patch.payout_account = read.value.payout_account;
      notes.push(read.value.payout_method ? `تم تحديث طريقة القبض إلى ${PAYOUT_METHOD_META[read.value.payout_method].label}.` : 'تمت إزالة طريقة القبض.');
    }
  }

  if (Object.keys(patch).length === 0) return NextResponse.json(withoutCredentials(applicant));

  const updated = await updateApplicantWork(applicant.id, patch);
  if (!updated) return notFound('المتقدم غير موجود');
  for (const message of notes) {
    await addNote(applicant.id, author.is_owner ? 'vendor' : 'supervisor', author.id, author.name, message, false);
  }
  return NextResponse.json(withoutCredentials(updated));
}
