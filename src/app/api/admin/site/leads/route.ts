import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/platform/session';
import { readLeads } from '@/lib/site/store';

/** GET (platform.view) → contact requests from the website, newest first. */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'platform.view');
  if (!auth.ok) return auth.response;
  return NextResponse.json({ leads: await readLeads() }, { headers: { 'Cache-Control': 'no-store' } });
}
