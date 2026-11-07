import { NextRequest, NextResponse } from 'next/server';
import { getAuditEvents } from '@/lib/repository';
import { requireAdmin } from '@/lib/platform/session';
import { isAuditAction, type PlatformAuditAction } from '@/lib/platform/audit';

/**
 * GET /api/admin/audit?vendorId=&action=&before=&limit= (platform.view) → audit events, newest first.
 * `action` may repeat; unknown actions are ignored. `before` pages by event time.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'platform.view');
  if (!auth.ok) return auth.response;
  const params = req.nextUrl.searchParams;
  const actions = params.getAll('action').filter(isAuditAction) as PlatformAuditAction[];
  const before = params.get('before');
  const limit = Number(params.get('limit') ?? 50);
  const events = await getAuditEvents({
    vendorId: params.get('vendorId') || undefined,
    actions,
    before: before && !Number.isNaN(Date.parse(before)) ? before : undefined,
    limit: Number.isInteger(limit) ? limit : 50,
  });
  return NextResponse.json({ events }, { headers: { 'Cache-Control': 'no-store' } });
}
