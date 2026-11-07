import { NextRequest, NextResponse } from 'next/server';
import { badRequest, fieldError, readJson } from '@/lib/http/json';
import { requireAdminTenant } from '@/lib/platform/session';
import { readDateOnly, readReason } from '@/lib/platform/rules';
import { operatorActor } from '@/lib/platform/service';
import { adjustPeriod, changePlan, endTrial, extendTrial } from '@/lib/platform/tenants';
import { asRecord, refused } from '@/lib/platform/http';

/**
 * POST /api/admin/tenants/[id]/subscription (billing.manage), every action with a reason:
 *  { action: "change_plan", plan_id, interval, coupon_code? }
 *  { action: "extend_trial", days }            1–90
 *  { action: "end_trial", convert }            convert = start the paid period now
 *  { action: "adjust_period", ends_on }        YYYY-MM-DD, either direction
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdminTenant(req, 'billing.manage', params.id);
  if (!auth.ok) return auth.response;
  const body = asRecord(await readJson(req));
  const reason = readReason(body.reason);
  if (!reason.ok) return fieldError(reason.error);
  const actor = operatorActor(auth.session.admin);
  const vendor = auth.vendor;

  switch (body.action) {
    case 'change_plan': {
      if (body.interval !== 'monthly' && body.interval !== 'annual') return badRequest('اختر فترة الدفع', { field: 'interval' });
      if (typeof body.plan_id !== 'string') return badRequest('اختر الباقة', { field: 'plan_id' });
      const outcome = await changePlan(actor, vendor, { plan_id: body.plan_id, interval: body.interval, coupon_code: typeof body.coupon_code === 'string' ? body.coupon_code : null }, reason.value);
      return outcome.ok ? NextResponse.json({ subscription: outcome.value }) : refused(outcome);
    }
    case 'extend_trial': {
      const outcome = await extendTrial(actor, vendor, typeof body.days === 'number' ? body.days : Number.NaN, reason.value);
      return outcome.ok ? NextResponse.json({ vendor: outcome.value }) : refused(outcome);
    }
    case 'end_trial': {
      const outcome = await endTrial(actor, vendor, body.convert === true, reason.value);
      return outcome.ok ? NextResponse.json({ vendor: outcome.value }) : refused(outcome);
    }
    case 'adjust_period': {
      const day = readDateOnly(body.ends_on);
      if (!day) return badRequest('اختر تاريخ النهاية', { field: 'ends_on' });
      // End of the chosen day, so "ends on the 30th" includes the 30th.
      const endsAt = new Date(Date.parse(day) + 24 * 60 * 60 * 1000 - 1).toISOString();
      const outcome = await adjustPeriod(actor, vendor, endsAt, reason.value);
      return outcome.ok ? NextResponse.json({ vendor: outcome.value }) : refused(outcome);
    }
    default:
      return badRequest('إجراء غير معروف', { field: 'action' });
  }
}
