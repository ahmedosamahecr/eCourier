import { NextRequest, NextResponse } from 'next/server';
import { addSupervisor, getSupervisorsByVendor, isSupervisorEmailTaken, withRepositoryWrite, withoutStaffCredentials } from '@/lib/repository';
import { generateInitialPassword, hashPassword } from '@/lib/security/password';
import { fieldError, readJson } from '@/lib/http/json';
import { requireStaff } from '@/lib/staff/session';
import { readNewMember } from '@/lib/staff/team-rules';
import { getTenantEntitlements, planLimitResponse } from '@/lib/platform/entitlements-server';

/** GET /api/supervisors → the signed-in member's team (team.manage). Never includes password hashes. */
export async function GET(req: NextRequest) {
  const auth = await requireStaff(req, 'team.manage');
  if (!auth.ok) return auth.response;
  const team = await getSupervisorsByVendor(auth.session.vendor.id);
  return NextResponse.json({ supervisors: team.map(withoutStaffCredentials) });
}

/**
 * POST /api/supervisors { name, phone, email, role } (team.manage) → creates a team member for the
 * caller's own company (any vendorId in the body is ignored) with a one-time password that is
 * returned exactly once and must be changed on first login.
 */
export async function POST(req: NextRequest) {
  const auth = await requireStaff(req, 'team.manage');
  if (!auth.ok) return auth.response;

  const read = readNewMember(await readJson(req));
  if (!read.ok) return fieldError(read.error);
  return withRepositoryWrite(async () => {
    const currentTeam = await getSupervisorsByVendor(auth.session.vendor.id);
    const entitlements = await getTenantEntitlements(auth.session.vendor.id);
    if (!entitlements.allows('max_staff_accounts', currentTeam.filter((member) => member.is_active).length)) return planLimitResponse('max_staff_accounts');
    if (await isSupervisorEmailTaken(read.value.email)) return fieldError({ field: 'email', message: 'هذا البريد مستخدم لحساب آخر' });

    const password = generateInitialPassword();
    const supervisor = await addSupervisor(auth.session.vendor.id, { ...read.value, password_hash: hashPassword(password) });
    return NextResponse.json({ supervisor: withoutStaffCredentials(supervisor), initial_password: password }, { status: 201 });
  });
}
