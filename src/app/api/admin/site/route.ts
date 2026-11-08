import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/platform/session';
import { readSiteDocument } from '@/lib/site/store';
import { editorState } from '@/lib/site/http';

/** GET /api/admin/site (platform.view) → the draft, its revision, the publish state and the version list. */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'platform.view');
  if (!auth.ok) return auth.response;
  return NextResponse.json(editorState(await readSiteDocument()), { headers: { 'Cache-Control': 'no-store' } });
}
