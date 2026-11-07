import { NextRequest, NextResponse } from 'next/server';
import { isSameOriginRequest } from '@/lib/http/request-guards';
import { forbidden } from '@/lib/http/json';
import { clearStaffCookie } from '@/lib/staff/session';

/** POST /api/staff/logout → clears the team session cookie. Works whether or not the session is still valid. */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return forbidden('طلب غير مسموح');
  const res = NextResponse.json({ ok: true });
  clearStaffCookie(res);
  return res;
}
