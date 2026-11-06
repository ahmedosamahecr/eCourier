import { NextRequest, NextResponse } from 'next/server';
import { isSameOriginRequest } from '@/lib/http/request-guards';
import { clearPortalCookie } from '@/lib/portal/session';

/** POST /api/portal/logout → drops the session cookie. */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: 'طلب غير مسموح' }, { status: 403 });
  const res = NextResponse.json({ ok: true });
  clearPortalCookie(res);
  return res;
}
