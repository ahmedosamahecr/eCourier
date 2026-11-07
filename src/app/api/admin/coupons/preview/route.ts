import { NextRequest, NextResponse } from 'next/server';
import { getCouponByCode, getCouponRedemptions, getPlanById } from '@/lib/repository';
import { badRequest, readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { COUPON_PROBLEM_MESSAGES, couponProblem, discountFor, normalizeCouponCode } from '@/lib/platform/coupons';
import { listPriceFor } from '@/lib/platform/billing';
import { asRecord } from '@/lib/platform/http';

/**
 * POST /api/admin/coupons/preview { code, plan_id, interval, vendor_id? } (billing.manage) →
 * { ok: true, list_piasters, discount_piasters, net_piasters } or { ok: false, error }. Writes nothing.
 */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, 'billing.manage');
  if (!auth.ok) return auth.response;
  const body = asRecord(await readJson(req));
  const interval = body.interval === 'annual' ? 'annual' : body.interval === 'monthly' ? 'monthly' : null;
  if (!interval || typeof body.plan_id !== 'string' || typeof body.code !== 'string') return badRequest('بيانات ناقصة');
  const plan = await getPlanById(body.plan_id);
  if (!plan) return badRequest('الباقة غير موجودة', { field: 'plan_id' });
  const coupon = await getCouponByCode(normalizeCouponCode(body.code));
  if (!coupon) return NextResponse.json({ ok: false, error: 'الكوبون غير موجود' });
  const problem = couponProblem(coupon, {
    planId: plan.id,
    interval,
    vendorId: typeof body.vendor_id === 'string' ? body.vendor_id : '__new__',
    now: Date.now(),
    redemptions: await getCouponRedemptions({ couponId: coupon.id }),
  });
  if (problem) return NextResponse.json({ ok: false, error: COUPON_PROBLEM_MESSAGES[problem] });
  const list = listPriceFor(plan, interval);
  const discount = discountFor(coupon.discount, list);
  return NextResponse.json({ ok: true, code: coupon.code, list_piasters: list, discount_piasters: discount, net_piasters: list - discount });
}
