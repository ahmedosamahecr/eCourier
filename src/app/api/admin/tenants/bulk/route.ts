import { NextRequest, NextResponse } from 'next/server';
import { getVendorById } from '@/lib/repository';
import { badRequest, fieldError, forbidden, readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { readReason } from '@/lib/platform/rules';
import { operatorActor } from '@/lib/platform/service';
import { bulkTenantAction, type BulkAction } from '@/lib/platform/tenants';
import { asRecord } from '@/lib/platform/http';
import type { Vendor } from '@/types';

const ACTIONS: readonly BulkAction[] = ['extend_trial', 'suspend', 'reactivate', 'mark_expired'];

/**
 * POST /api/admin/tenants/bulk { action, vendor_ids, reason, days? } — extend_trial needs
 * billing.manage, the status actions tenants.manage. Each tenant is processed and audited on its
 * own; the answer lists who was done and who was skipped and why.
 */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, 'platform.view');
  if (!auth.ok) return auth.response;
  const body = asRecord(await readJson(req));
  const action = body.action as BulkAction;
  if (!ACTIONS.includes(action)) return badRequest('إجراء غير معروف', { field: 'action' });
  if (!auth.session.permissions.has(action === 'extend_trial' ? 'billing.manage' : 'tenants.manage')) return forbidden();
  const ids = Array.isArray(body.vendor_ids) ? [...new Set(body.vendor_ids.filter((id): id is string => typeof id === 'string'))] : [];
  if (ids.length === 0 || ids.length > 500) return badRequest('اختر شركة واحدة على الأقل', { field: 'vendor_ids' });
  const reason = readReason(body.reason);
  if (!reason.ok) return fieldError(reason.error);
  const days = typeof body.days === 'number' ? body.days : 7;
  const vendors = (await Promise.all(ids.map((id) => getVendorById(id)))).filter((v): v is Vendor => v !== null);
  const result = await bulkTenantAction(operatorActor(auth.session.admin), vendors, action, reason.value, days);
  const missing = ids.filter((id) => !vendors.some((v) => v.id === id)).map((id) => ({ id, name: id, error: 'الشركة غير موجودة' }));
  return NextResponse.json({ done: result.done, skipped: [...result.skipped, ...missing] });
}
