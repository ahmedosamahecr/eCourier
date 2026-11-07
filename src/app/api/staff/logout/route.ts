import { NextRequest, NextResponse } from 'next/server';
import { isSameOriginRequest } from '@/lib/http/request-guards';
import { forbidden } from '@/lib/http/json';
import { clearStaffCookie } from '@/lib/staff/session';
import { clearSupportCookie } from '@/lib/platform/support';

/**
 * POST /api/staff/logout → clears the team session cookie, and any platform support session cookie
 * (so a support session cannot bounce back after sign-out). Works whether or not they are valid.
 */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return forbidden('طلب غير مسموح');
  const res = NextResponse.json({ ok: true });
  clearStaffCookie(res);
  clearSupportCookie(res);
  return res;
}
