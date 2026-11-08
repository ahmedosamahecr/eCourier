import { NextRequest, NextResponse } from 'next/server';
import { setPortalPassword } from '@/lib/repository';
import { hashPassword, portalPasswordError, verifyPassword } from '@/lib/security/password';
import { createFailureLimiter } from '@/lib/security/rate-limit';
import { isSameOriginRequest } from '@/lib/http/request-guards';
import { badRequest, readJson } from '@/lib/http/json';
import { readPortalApplicant, setPortalCookie } from '@/lib/portal/session';

/** 8 wrong current passwords per account within 15 minutes. */
const perAccount = createFailureLimiter('portal-password', 8, 15 * 60 * 1000);

/**
 * POST /api/portal/password { current_password, new_password } → changes the courier's password.
 * Required on first login (the team hands over a one-time password). The session cookie is re-issued
 * because the token is tied to the password hash; other devices are signed out.
 */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: 'طلب غير مسموح' }, { status: 403 });
  const applicant = await readPortalApplicant(req);
  if (!applicant) return NextResponse.json({ error: 'انتهت جلستك. سجّل الدخول مرة أخرى.', code: 'session' }, { status: 401 });

  const body = (await readJson(req)) as { current_password?: unknown; new_password?: unknown } | null;
  const current = typeof body?.current_password === 'string' ? body.current_password : '';
  const next = typeof body?.new_password === 'string' ? body.new_password : '';
  if (!current) return badRequest('اكتب كلمة المرور الحالية', { field: 'current_password' });
  const problem = portalPasswordError(next);
  if (problem) return badRequest(problem, { field: 'new_password' });
  if (next === current) return badRequest('اختر كلمة مرور مختلفة عن الحالية', { field: 'new_password' });

  if (await perAccount.isBlocked(applicant.id)) {
    return NextResponse.json({ error: 'محاولات كثيرة غير صحيحة. حاول مرة أخرى بعد ربع ساعة.' }, { status: 429 });
  }
  if (!verifyPassword(current, applicant.portal_password_hash)) {
    await perAccount.recordFailure(applicant.id);
    return badRequest('كلمة المرور الحالية غير صحيحة', { field: 'current_password' });
  }
  await perAccount.reset(applicant.id);

  const updated = await setPortalPassword(applicant.id, hashPassword(next));
  if (!updated) return NextResponse.json({ error: 'الحساب غير موجود' }, { status: 404 });
  const res = NextResponse.json({ ok: true });
  setPortalCookie(res, updated);
  return res;
}
