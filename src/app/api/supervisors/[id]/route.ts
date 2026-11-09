import { NextRequest, NextResponse } from 'next/server';
import { getSupervisorById, getSupervisorsByVendor, isSupervisorEmailTaken, removeSupervisor, updateSupervisor, withRepositoryWrite, withoutStaffCredentials } from '@/lib/repository';
import { badRequest, fieldError, notFound, readJson } from '@/lib/http/json';
import { requireStaff, type StaffSession } from '@/lib/staff/session';
import { readMemberPatch } from '@/lib/staff/team-rules';
import { getTenantEntitlements, planLimitResponse } from '@/lib/platform/entitlements-server';
import type { Supervisor } from '@/types';

/** The member with this id in the caller's company, or null (other companies' members do not exist here). */
async function teamMember(session: StaffSession, id: string): Promise<Supervisor | null> {
  const member = await getSupervisorById(id);
  return member && member.vendor_id === session.vendor.id ? member : null;
}

/**
 * PATCH /api/supervisors/[id] { name?, phone?, email?, role?, is_active? } (team.manage).
 * The owner's role and access never change, and nobody can demote or deactivate themselves, so a
 * company always keeps at least one active member with full access.
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireStaff(req, 'team.manage');
  if (!auth.ok) return auth.response;
  const member = await teamMember(auth.session, params.id);
  if (!member) return notFound('العضو غير موجود');

  const read = readMemberPatch(await readJson(req));
  if (!read.ok) return fieldError(read.error);
  const patch = read.value;

  const touchesAccess = patch.role !== undefined || patch.is_active !== undefined;
  if (touchesAccess && member.is_owner) return badRequest('مالك الحساب يحتفظ بالصلاحية الكاملة دائمًا');
  if (touchesAccess && member.id === auth.session.supervisor.id) return badRequest('لا يمكنك تغيير دورك أو تعطيل حسابك بنفسك');
  if (patch.email !== undefined && (await isSupervisorEmailTaken(patch.email, member.id))) {
    return fieldError({ field: 'email', message: 'هذا البريد مستخدم لحساب آخر' });
  }
  if (patch.is_active === true && !member.is_active) {
    return withRepositoryWrite(async () => {
      const current = await teamMember(auth.session, member.id);
      if (!current) return notFound('العضو غير موجود');
      const team = await getSupervisorsByVendor(auth.session.vendor.id);
      const entitlements = await getTenantEntitlements(auth.session.vendor.id);
      if (!entitlements.allows('max_staff_accounts', team.filter((item) => item.is_active).length)) return planLimitResponse('max_staff_accounts');
      const updated = await updateSupervisor(current.id, patch);
      return updated ? NextResponse.json(withoutStaffCredentials(updated)) : notFound('العضو غير موجود');
    });
  }

  const updated = await updateSupervisor(member.id, patch);
  if (!updated) return notFound('العضو غير موجود');
  return NextResponse.json(withoutStaffCredentials(updated));
}

/** DELETE /api/supervisors/[id] (team.manage): removes the member; their applicants become unassigned. */
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireStaff(req, 'team.manage');
  if (!auth.ok) return auth.response;
  const member = await teamMember(auth.session, params.id);
  if (!member) return notFound('العضو غير موجود');
  if (member.is_owner) return badRequest('لا يمكن حذف مالك الحساب');
  if (member.id === auth.session.supervisor.id) return badRequest('لا يمكنك حذف حسابك بنفسك');

  await removeSupervisor(member.id);
  return NextResponse.json({ ok: true });
}
