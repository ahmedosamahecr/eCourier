import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/platform/session';
import { countNewLeads, readLeads } from '@/lib/site/store';

/** GET (platform.view) → contact requests, or only a privacy-preserving new-count summary. */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'platform.view');
  if (!auth.ok) return auth.response;
  const headers = { 'Cache-Control': 'no-store, max-age=0' };
  if (req.nextUrl.searchParams.get('summary') === '1') {
    return NextResponse.json({ new_count: await countNewLeads() }, { headers });
  }
  return NextResponse.json({ leads: await readLeads() }, { headers });
}
