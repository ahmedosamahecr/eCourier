import { NextRequest, NextResponse } from 'next/server';
import { getSupervisorById, getVendorById, withoutStaffCredentials } from '@/lib/repository';
import { fieldError, notFound, readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { readReason } from '@/lib/platform/rules';
import { operatorActor } from '@/lib/platform/service';
import { resetStaffPassword } from '@/lib/platform/tenants';
import { asRecord, refused } from '@/lib/platform/http';

/**
 * POST /api/admin/staff/[id]/password { reason } (staff.emergency) → a one-time password for a tenant
 * staff member, returned exactly once. The new hash ends every session that account had.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin(req, 'staff.emergency');
  if (!auth.ok) return auth.response;
  const member = await getSupervisorById(params.id);
  const vendor = member ? await getVendorById(member.vendor_id) : null;
  if (!member || !vendor) return notFound('العضو غير موجود');
  const reason = readReason(asRecord(await readJson(req)).reason);
  if (!reason.ok) return fieldError(reason.error);
  const outcome = await resetStaffPassword(operatorActor(auth.session.admin), vendor, member, reason.value);
  if (!outcome.ok) return refused(outcome);
  return NextResponse.json({ member: withoutStaffCredentials(outcome.value.member), initial_password: outcome.value.password });
}
