import { NextRequest, NextResponse } from 'next/server';
import { getCouponById } from '@/lib/repository';
import { badRequest, notFound, readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { readDateOnly } from '@/lib/platform/rules';
import { operatorActor } from '@/lib/platform/service';
import { updateCouponEntry, type CouponPatch } from '@/lib/platform/catalog';
import { asRecord, refused } from '@/lib/platform/http';

/**
 * PATCH (catalog.manage) { description?, ends_on? (YYYY-MM-DD or null), max_redemptions? (number or null), is_active? }.
 * Discount, plans and interval never change after creation, so the redemption history stays consistent.
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin(req, 'catalog.manage');
  if (!auth.ok) return auth.response;
  const coupon = await getCouponById(params.id);
  if (!coupon) return notFound('الكوبون غير موجود');
  const body = asRecord(await readJson(req));
  for (const locked of ['code', 'discount_type', 'percent', 'amount_piasters', 'plan_ids', 'interval', 'starts_on']) {
    if (locked in body) return badRequest('هذا الحقل لا يتغير بعد إنشاء الكوبون', { field: locked });
  }
  const patch: CouponPatch = {};
  if ('description' in body) {
    if (typeof body.description !== 'string' || body.description.trim().length > 200) return badRequest('وصف غير صالح', { field: 'description' });
    patch.description = body.description.trim();
  }
  if ('ends_on' in body) {
    if (body.ends_on === null || body.ends_on === '') patch.ends_at = null;
    else {
      const day = readDateOnly(body.ends_on);
      if (!day) return badRequest('تاريخ نهاية غير صالح', { field: 'ends_on' });
      patch.ends_at = new Date(Date.parse(day) + 24 * 60 * 60 * 1000).toISOString();
    }
  }
  if ('max_redemptions' in body) {
    const max = body.max_redemptions;
    if (max !== null && (typeof max !== 'number' || !Number.isInteger(max) || max < 1)) return badRequest('حد الاستخدام رقم صحيح من 1', { field: 'max_redemptions' });
    patch.max_redemptions = max as number | null;
  }
  if ('is_active' in body) {
    if (typeof body.is_active !== 'boolean') return badRequest('قيمة غير صالحة', { field: 'is_active' });
    patch.is_active = body.is_active;
  }
  const outcome = await updateCouponEntry(operatorActor(auth.session.admin), coupon, patch);
  return outcome.ok ? NextResponse.json({ coupon: outcome.value }) : refused(outcome);
}
