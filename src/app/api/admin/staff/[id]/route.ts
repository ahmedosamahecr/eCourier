import { NextRequest, NextResponse } from 'next/server';
import { getSupervisorById, getVendorById, withoutStaffCredentials } from '@/lib/repository';
import { badRequest, fieldError, notFound, readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { readReason } from '@/lib/platform/rules';
import { operatorActor } from '@/lib/platform/service';
import { setStaffActive } from '@/lib/platform/tenants';
import { asRecord, refused } from '@/lib/platform/http';

/**
 * PATCH /api/admin/staff/[id] { is_active, reason } (staff.emergency): deactivate a compromised tenant
 * staff account, or reactivate it. May target the owner (design.md D13). No staff creation here.
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin(req, 'staff.emergency');
  if (!auth.ok) return auth.response;
  const member = await getSupervisorById(params.id);
  const vendor = member ? await getVendorById(member.vendor_id) : null;
  if (!member || !vendor) return notFound('العضو غير موجود');
  const body = asRecord(await readJson(req));
  if (typeof body.is_active !== 'boolean') return badRequest('قيمة غير صالحة', { field: 'is_active' });
  const reason = readReason(body.reason);
  if (!reason.ok) return fieldError(reason.error);
  const outcome = await setStaffActive(operatorActor(auth.session.admin), vendor, member, body.is_active, reason.value);
  return outcome.ok ? NextResponse.json({ member: withoutStaffCredentials(outcome.value) }) : refused(outcome);
}
