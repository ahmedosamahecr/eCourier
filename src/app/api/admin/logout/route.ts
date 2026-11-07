import { NextRequest, NextResponse } from 'next/server';
import { isSameOriginRequest } from '@/lib/http/request-guards';
import { forbidden } from '@/lib/http/json';
import { clearAdminCookies } from '@/lib/platform/session';

/** POST /api/admin/logout → clears the operator cookie and any support session cookie. */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return forbidden('طلب غير مسموح');
  const res = NextResponse.json({ ok: true });
  clearAdminCookies(res);
  return res;
}
