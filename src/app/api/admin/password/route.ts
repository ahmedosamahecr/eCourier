import { NextRequest, NextResponse } from 'next/server';
import { setSuperAdminPassword } from '@/lib/repository';
import { hashPassword, verifyPassword } from '@/lib/security/password';
import { createFailureLimiter } from '@/lib/security/rate-limit';
import { badRequest, notFound, readJson } from '@/lib/http/json';
import { requireAdmin, setAdminCookie } from '@/lib/platform/session';
import { adminPasswordProblem } from '@/lib/platform/rules';
import { recordOperatorPasswordChange } from '@/lib/platform/service';

/** 5 wrong current passwords per operator within 15 minutes. */
const perAccount = createFailureLimiter('admin-password', 5, 15 * 60 * 1000);

/**
 * POST /api/admin/password { current_password, new_password } → changes the signed-in operator's
 * own password (required after a one-time password). The cookie is re-issued because the token is
 * tied to the hash; every other device and support session is signed out.
 */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, undefined, { allowPendingPassword: true });
  if (!auth.ok) return auth.response;
  const { admin } = auth.session;

  const body = (await readJson(req)) as { current_password?: unknown; new_password?: unknown } | null;
  const current = typeof body?.current_password === 'string' ? body.current_password : '';
  const next = typeof body?.new_password === 'string' ? body.new_password : '';
  if (!current) return badRequest('اكتب كلمة المرور الحالية', { field: 'current_password' });
  const problem = adminPasswordProblem(next);
  if (problem) return badRequest(problem, { field: 'new_password' });
  if (next === current) return badRequest('اختر كلمة مرور مختلفة عن الحالية', { field: 'new_password' });

  if (await perAccount.isBlocked(admin.id)) {
    return NextResponse.json({ error: 'محاولات كثيرة غير صحيحة. حاول مرة أخرى بعد ربع ساعة.' }, { status: 429 });
  }
  if (!verifyPassword(current, admin.password_hash)) {
    await perAccount.recordFailure(admin.id);
    return badRequest('كلمة المرور الحالية غير صحيحة', { field: 'current_password' });
  }
  await perAccount.reset(admin.id);

  const updated = await setSuperAdminPassword(admin.id, hashPassword(next), false);
  if (!updated) return notFound('الحساب غير موجود');
  await recordOperatorPasswordChange(updated);
  const res = NextResponse.json({ ok: true });
  setAdminCookie(res, updated);
  return res;
}
