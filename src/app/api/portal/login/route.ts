import { NextRequest, NextResponse } from 'next/server';
import { getApplicantByPortalUsername, getVendorBySlug, recordPortalLogin } from '@/lib/repository';
import { normalizeUsername, verifyPassword } from '@/lib/security/password';
import { createFailureLimiter } from '@/lib/security/rate-limit';
import { clientIp, isSameOriginRequest } from '@/lib/http/request-guards';
import { badRequest, readJson } from '@/lib/http/json';
import { canUsePortal, setPortalCookie } from '@/lib/portal/session';
import { TENANT_INACTIVE_ERROR, tenantCanOperate } from '@/lib/platform/tenant-access';
import { getTenantEntitlements, planLimitResponse } from '@/lib/platform/entitlements-server';

/** 8 wrong tries per account, or 30 per IP, within 15 minutes (same budget as the tracking login). */
const perAccount = createFailureLimiter('portal-account', 8, 15 * 60 * 1000);
const perIp = createFailureLimiter('portal-ip', 30, 15 * 60 * 1000);

const WRONG = 'اسم المستخدم أو كلمة المرور غير صحيحة.';

/**
 * POST /api/portal/login { slug, username, password } → sets the 30-day session cookie.
 * The same answer for an unknown username and a wrong password, so usernames cannot be probed.
 */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: 'طلب غير مسموح' }, { status: 403 });
  const body = (await readJson(req)) as { slug?: unknown; username?: unknown; password?: unknown } | null;
  const slug = typeof body?.slug === 'string' ? body.slug : '';
  const username = typeof body?.username === 'string' ? normalizeUsername(body.username) : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!slug || !username || !password) return badRequest('اكتب اسم المستخدم وكلمة المرور');

  const vendor = await getVendorBySlug(slug);
  if (!vendor) return NextResponse.json({ error: 'الصفحة غير موجودة' }, { status: 404 });
  if (!tenantCanOperate(vendor)) return NextResponse.json({ error: TENANT_INACTIVE_ERROR, code: 'tenant_inactive' }, { status: 403 });
  if (!(await getTenantEntitlements(vendor.id)).has('courier_portal')) return planLimitResponse('courier_portal');

  const ip = clientIp(req);
  const accountKey = `${vendor.id}:${username}`;
  if ((await perAccount.isBlocked(accountKey)) || (await perIp.isBlocked(ip))) {
    return NextResponse.json({ error: 'محاولات كثيرة غير صحيحة. حاول مرة أخرى بعد ربع ساعة.' }, { status: 429 });
  }

  const applicant = await getApplicantByPortalUsername(vendor.id, username);
  if (!applicant || !canUsePortal(applicant) || !verifyPassword(password, applicant.portal_password_hash)) {
    await Promise.all([perAccount.recordFailure(accountKey), perIp.recordFailure(ip)]);
    return NextResponse.json({ error: WRONG }, { status: 401 });
  }
  await perAccount.reset(accountKey);
  await recordPortalLogin(applicant.id);

  const res = NextResponse.json({ ok: true, must_change_password: applicant.portal_must_change_password });
  setPortalCookie(res, applicant);
  return res;
}
