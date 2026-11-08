import { NextRequest, NextResponse } from 'next/server';
import { getSupervisorByEmail, recordStaffLogin } from '@/lib/repository';
import { verifyPassword } from '@/lib/security/password';
import { createFailureLimiter } from '@/lib/security/rate-limit';
import { clientIp, isSameOriginRequest } from '@/lib/http/request-guards';
import { badRequest, forbidden, readJson } from '@/lib/http/json';
import { canSignIn, setStaffCookie } from '@/lib/staff/session';

/** 8 wrong tries per email, or 30 per IP, within 15 minutes (same budget as the portal login). */
const perAccount = createFailureLimiter('staff-account', 8, 15 * 60 * 1000);
const perIp = createFailureLimiter('staff-ip', 30, 15 * 60 * 1000);

const WRONG = 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';

/**
 * POST /api/staff/login { email, password } → sets the 7-day team session cookie.
 * One answer for an unknown email, a wrong password and a deactivated account, so accounts cannot
 * be probed.
 */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return forbidden('طلب غير مسموح');
  const body = (await readJson(req)) as { email?: unknown; password?: unknown } | null;
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!email || !password) return badRequest('اكتب البريد الإلكتروني وكلمة المرور');

  const ip = clientIp(req);
  if ((await perAccount.isBlocked(email)) || (await perIp.isBlocked(ip))) {
    return NextResponse.json({ error: 'محاولات كثيرة غير صحيحة. حاول مرة أخرى بعد ربع ساعة.' }, { status: 429 });
  }

  const supervisor = await getSupervisorByEmail(email);
  if (!supervisor || !canSignIn(supervisor) || !verifyPassword(password, supervisor.password_hash)) {
    await Promise.all([perAccount.recordFailure(email), perIp.recordFailure(ip)]);
    return NextResponse.json({ error: WRONG }, { status: 401 });
  }
  await perAccount.reset(email);
  await recordStaffLogin(supervisor.id);

  const res = NextResponse.json({ ok: true, must_change_password: supervisor.must_change_password });
  setStaffCookie(res, supervisor);
  return res;
}
