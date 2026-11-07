import { NextRequest, NextResponse } from 'next/server';
import { getCouponRedemptions, getCoupons } from '@/lib/repository';
import { fieldError, readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { readCouponInput } from '@/lib/platform/rules';
import { operatorActor } from '@/lib/platform/service';
import { createCouponEntry } from '@/lib/platform/catalog';
import { refused } from '@/lib/platform/http';

/** GET (platform.view) → coupons with their live redemption counts. */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'platform.view');
  if (!auth.ok) return auth.response;
  const [coupons, redemptions] = await Promise.all([getCoupons(), getCouponRedemptions()]);
  return NextResponse.json({ coupons: coupons.map((c) => ({ ...c, redemption_count: redemptions.filter((r) => r.coupon_id === c.id).length })) });
}

/** POST (catalog.manage) { code, description, discount_type, percent | amount_piasters, plan_ids|null, interval|null, starts_on, ends_on?, max_redemptions?, once_per_tenant }. */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, 'catalog.manage');
  if (!auth.ok) return auth.response;
  const read = readCouponInput(await readJson(req));
  if (!read.ok) return fieldError(read.error);
  const outcome = await createCouponEntry(operatorActor(auth.session.admin), read.value);
  return outcome.ok ? NextResponse.json({ coupon: outcome.value }, { status: 201 }) : refused(outcome);
}
