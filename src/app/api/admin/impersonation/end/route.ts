import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminById, getVendorById } from '@/lib/repository';
import { isSameOriginRequest } from '@/lib/http/request-guards';
import { forbidden } from '@/lib/http/json';
import { supportTokenClaims, verifySupportToken } from '@/lib/security/signing';
import { SUPPORT_COOKIE } from '@/lib/platform/session';
import { clearSupportCookie, recordSupportEnd } from '@/lib/platform/support';

/**
 * POST /api/admin/impersonation/end → ends the support session from this browser (the cookie is
 * cleared whether or not it is still valid) and logs the end when the token checks out.
 */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return forbidden('طلب غير مسموح');
  const token = req.cookies.get(SUPPORT_COOKIE)?.value;
  const claims = supportTokenClaims(token);
  let vendorId: string | null = null;
  if (claims) {
    const [admin, vendor] = await Promise.all([getSuperAdminById(claims.adminId), getVendorById(claims.vendorId)]);
    if (admin && vendor && verifySupportToken(token, admin.id, vendor.id, admin.password_hash)) {
      await recordSupportEnd(admin, vendor);
      vendorId = vendor.id;
    }
  }
  const res = NextResponse.json({ ok: true, redirect: vendorId ? `/admin/tenants/${vendorId}` : '/admin' });
  clearSupportCookie(res);
  return res;
}
