import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminByEmail, recordAdminLogin } from '@/lib/repository';
import { verifyPassword } from '@/lib/security/password';
import { createFailureLimiter } from '@/lib/security/rate-limit';
import { clientIp, isSameOriginRequest } from '@/lib/http/request-guards';
import { badRequest, forbidden, readJson } from '@/lib/http/json';
import { ensureBootstrapAdmin } from '@/lib/platform/bootstrap';
import { canAdminSignIn, setAdminCookie } from '@/lib/platform/session';
import { recordOperatorSignIn } from '@/lib/platform/service';

/** Stricter than the team login: 5 wrong tries per email, or 20 per IP, within 15 minutes. */
const perAccount = createFailureLimiter('admin-account', 5, 15 * 60 * 1000);
const perIp = createFailureLimiter('admin-ip', 20, 15 * 60 * 1000);

const WRONG = 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';

/**
 * POST /api/admin/login { email, password } → sets the 12-hour operator cookie. One answer for an
 * unknown email, a wrong password and a deactivated account. Creates the first operator from env
 * when none exists yet (src/lib/platform/bootstrap.ts).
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

  await ensureBootstrapAdmin();
  const admin = await getSuperAdminByEmail(email);
  if (!admin || !canAdminSignIn(admin) || !verifyPassword(password, admin.password_hash)) {
    await Promise.all([perAccount.recordFailure(email), perIp.recordFailure(ip)]);
    return NextResponse.json({ error: WRONG }, { status: 401 });
  }
  await perAccount.reset(email);
  await recordAdminLogin(admin.id);
  await recordOperatorSignIn(admin);

  const res = NextResponse.json({ ok: true, must_change_password: admin.must_change_password });
  setAdminCookie(res, admin);
  return res;
}
