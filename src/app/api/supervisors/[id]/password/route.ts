import { NextRequest, NextResponse } from 'next/server';
import { getSupervisorById, setSupervisorPassword, withoutStaffCredentials } from '@/lib/repository';
import { generateInitialPassword, hashPassword } from '@/lib/security/password';
import { badRequest, notFound } from '@/lib/http/json';
import { requireStaff } from '@/lib/staff/session';

/**
 * POST /api/supervisors/[id]/password (team.manage) → issues a new one-time password for a team
 * member who forgot theirs. Returned exactly once, never stored in clear. The new hash invalidates
 * every session the member had. Use /api/staff/password to change your own.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireStaff(req, 'team.manage');
  if (!auth.ok) return auth.response;
  const member = await getSupervisorById(params.id);
  if (!member || member.vendor_id !== auth.session.vendor.id) return notFound('العضو غير موجود');
  if (member.id === auth.session.supervisor.id) return badRequest('غيّر كلمة مرورك من صفحة «تغيير كلمة المرور»');

  const password = generateInitialPassword();
  const updated = await setSupervisorPassword(member.id, hashPassword(password), true);
  if (!updated) return notFound('العضو غير موجود');
  return NextResponse.json({ supervisor: withoutStaffCredentials(updated), initial_password: password });
}
