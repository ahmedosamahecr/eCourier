import { NextRequest, NextResponse } from 'next/server';
import { badRequest, fieldError, readJson } from '@/lib/http/json';
import { requireAdminTenant } from '@/lib/platform/session';
import { readReason } from '@/lib/platform/rules';
import { isTenantStatusAction } from '@/lib/platform/billing';
import { changeTenantStatus, operatorActor } from '@/lib/platform/service';

/**
 * POST /api/admin/tenants/[id]/status { action: suspend | reactivate | mark_expired, reason }
 * (tenants.manage). Replaces the old call to the tenant-side PATCH /api/vendors/[id], which must
 * never accept a subscription status (design.md D20). Every change is written to the audit log.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdminTenant(req, 'tenants.manage', params.id);
  if (!auth.ok) return auth.response;
  const body = (await readJson(req)) as { action?: unknown; reason?: unknown } | null;
  if (!isTenantStatusAction(body?.action)) return badRequest('إجراء غير معروف', { field: 'action' });
  const reason = readReason(body?.reason);
  if (!reason.ok) return fieldError(reason.error);

  const outcome = await changeTenantStatus(operatorActor(auth.session.admin), auth.vendor, body.action, reason.value);
  if (!outcome.ok) return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  return NextResponse.json({ vendor: outcome.value });
}
