import { NextRequest, NextResponse } from 'next/server';
import { setSupervisorPassword } from '@/lib/repository';
import { hashPassword, portalPasswordError, verifyPassword } from '@/lib/security/password';
import { createFailureLimiter } from '@/lib/security/rate-limit';
import { badRequest, notFound, readJson } from '@/lib/http/json';
import { requireStaff, setStaffCookie } from '@/lib/staff/session';

/** 8 wrong current passwords per account within 15 minutes. */
const perAccount = createFailureLimiter('staff-password', 8, 15 * 60 * 1000);

/**
 * POST /api/staff/password { current_password, new_password } → changes the signed-in member's own
 * password. Required on first login (the owner hands over a one-time password). The cookie is
 * re-issued because the token is tied to the hash; every other device is signed out.
 */
export async function POST(req: NextRequest) {
  const auth = await requireStaff(req, undefined, { allowPendingPassword: true });
  if (!auth.ok) return auth.response;
  const { supervisor } = auth.session;

  const body = (await readJson(req)) as { current_password?: unknown; new_password?: unknown } | null;
  const current = typeof body?.current_password === 'string' ? body.current_password : '';
  const next = typeof body?.new_password === 'string' ? body.new_password : '';
  if (!current) return badRequest('اكتب كلمة المرور الحالية', { field: 'current_password' });
  const problem = portalPasswordError(next);
  if (problem) return badRequest(problem, { field: 'new_password' });
  if (next === current) return badRequest('اختر كلمة مرور مختلفة عن الحالية', { field: 'new_password' });

  if (await perAccount.isBlocked(supervisor.id)) {
    return NextResponse.json({ error: 'محاولات كثيرة غير صحيحة. حاول مرة أخرى بعد ربع ساعة.' }, { status: 429 });
  }
  if (!verifyPassword(current, supervisor.password_hash)) {
    await perAccount.recordFailure(supervisor.id);
    return badRequest('كلمة المرور الحالية غير صحيحة', { field: 'current_password' });
  }
  await perAccount.reset(supervisor.id);

  const updated = await setSupervisorPassword(supervisor.id, hashPassword(next), false);
  if (!updated) return notFound('الحساب غير موجود');
  const res = NextResponse.json({ ok: true });
  setStaffCookie(res, updated);
  return res;
}
