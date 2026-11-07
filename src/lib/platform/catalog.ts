/**
 * Plan and coupon writes (design.md §7.5, §7.8, D8–D10), each paired with its audit event.
 */
import type { Coupon, Plan } from '@/types';
import {
  createCoupon,
  createPlan,
  deletePlan,
  getCouponRedemptions,
  getVendorSubscriptions,
  isPlanReferenced,
  updateCoupon,
  updatePlan,
  type PlanPatch,
} from '@/lib/repository';
import { formatPiasters } from '@/lib/money';
import { audit, type AuditActor, type ServiceResult } from './service';
import type { CouponInput, PlanInput } from './rules';

const refuse = (status: 400 | 404 | 409, error: string, field?: string) => ({ ok: false as const, status, error, field });

export async function tenantsOnPlan(planId: string): Promise<number> {
  return (await getVendorSubscriptions()).filter((s) => s.plan_id === planId).length;
}

export async function createPlanEntry(actor: AuditActor, input: PlanInput): Promise<ServiceResult<Plan>> {
  const plan = await createPlan({ ...input, currency: 'EGP' });
  if (!plan) return refuse(400, 'يوجد باقة بهذا الكود بالفعل', 'code');
  await audit(actor, 'plan.created', {
    targetType: 'plan',
    targetId: plan.id,
    summary: `باقة جديدة: ${plan.name} (${formatPiasters(plan.monthly_price_piasters)} شهريًا، ${formatPiasters(plan.annual_price_piasters)} سنويًا)`,
    details: { code: plan.code },
  });
  return { ok: true, value: plan };
}

/**
 * A new price applies to new subscriptions only (D8). New entitlements apply at once to every tenant
 * on the plan, so changing them on a plan in use needs a reason.
 */
export async function updatePlanEntry(actor: AuditActor, plan: Plan, patch: Partial<PlanInput> & { is_archived?: boolean }, reason: string | null): Promise<ServiceResult<Plan>> {
  const entitlementsChanged = patch.entitlements !== undefined && JSON.stringify(patch.entitlements) !== JSON.stringify(plan.entitlements);
  const inUse = await tenantsOnPlan(plan.id);
  if (entitlementsChanged && inUse > 0 && !reason) return refuse(400, `تغيير المزايا يؤثر فورًا على ${inUse} شركة؛ اكتب السبب`, 'reason');
  if (patch.is_archived !== undefined && patch.is_archived !== plan.is_archived && !reason) return refuse(400, 'اكتب سبب الأرشفة', 'reason');
  const { code: _code, ...rest } = patch;
  const changes = Object.fromEntries(Object.entries(rest).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(plan[key as keyof Plan]))) as PlanPatch;
  if (Object.keys(changes).length === 0) return { ok: true, value: plan };
  const updated = await updatePlan(plan.id, changes);
  if (!updated) return refuse(404, 'الباقة غير موجودة');
  const action = changes.is_archived === true ? 'plan.archived' : changes.is_archived === false ? 'plan.unarchived' : 'plan.updated';
  await audit(actor, action, {
    targetType: 'plan',
    targetId: plan.id,
    summary: `${plan.name}: ${action === 'plan.updated' ? `تعديل ${Object.keys(changes).join('، ')}${entitlementsChanged ? ` (يؤثر على ${inUse} شركة)` : ''}` : action === 'plan.archived' ? 'أرشفة' : 'إلغاء الأرشفة'}`,
    reason,
    details: Object.fromEntries(Object.keys(changes).map((key) => [key, { before: plan[key as keyof Plan], after: updated[key as keyof Plan] }])),
  });
  return { ok: true, value: updated };
}

/** Hard delete only for a plan nothing references (D9); otherwise archive. */
export async function deletePlanEntry(actor: AuditActor, plan: Plan, reason: string): Promise<ServiceResult<null>> {
  if (await isPlanReferenced(plan.id)) return refuse(409, 'الباقة مستخدمة في اشتراكات أو مدفوعات أو كوبونات؛ أرشفها بدل الحذف');
  await deletePlan(plan.id);
  await audit(actor, 'plan.deleted', { targetType: 'plan', targetId: plan.id, summary: `حذف الباقة ${plan.name}`, reason, details: { code: plan.code } });
  return { ok: true, value: null };
}

export async function createCouponEntry(actor: AuditActor, input: CouponInput): Promise<ServiceResult<Coupon>> {
  const coupon = await createCoupon({ ...input, is_active: true, created_by: actor.id ?? 'system' });
  if (!coupon) return refuse(400, 'يوجد كوبون بهذا الكود بالفعل', 'code');
  await audit(actor, 'coupon.created', {
    targetType: 'coupon',
    targetId: coupon.id,
    summary: `كوبون جديد ${coupon.code}: ${coupon.discount.type === 'percent' ? `${coupon.discount.percent}%` : formatPiasters(coupon.discount.amount_piasters)}${coupon.interval === 'annual' ? ' للاشتراك السنوي' : ''}`,
  });
  return { ok: true, value: coupon };
}

export interface CouponPatch {
  description?: string;
  ends_at?: string | null;
  max_redemptions?: number | null;
  is_active?: boolean;
}

/** After a first redemption only description, end date, limit (not below usage) and active flag may change. */
export async function updateCouponEntry(actor: AuditActor, coupon: Coupon, patch: CouponPatch): Promise<ServiceResult<Coupon>> {
  const used = (await getCouponRedemptions({ couponId: coupon.id })).length;
  if (patch.max_redemptions !== undefined && patch.max_redemptions !== null && patch.max_redemptions < used) {
    return refuse(400, `استُخدم الكوبون ${used} مرة؛ لا يمكن أن يقل الحد عن ذلك`, 'max_redemptions');
  }
  if (patch.ends_at && Date.parse(patch.ends_at) <= Date.parse(coupon.starts_at)) return refuse(400, 'النهاية يجب أن تكون بعد البداية', 'ends_on');
  const changes = Object.fromEntries(Object.entries(patch).filter(([key, value]) => value !== undefined && value !== coupon[key as keyof Coupon]));
  if (Object.keys(changes).length === 0) return { ok: true, value: coupon };
  const updated = await updateCoupon(coupon.id, changes);
  if (!updated) return refuse(404, 'الكوبون غير موجود');
  await audit(actor, changes.is_active === false ? 'coupon.deactivated' : 'coupon.updated', {
    targetType: 'coupon',
    targetId: coupon.id,
    summary: `${coupon.code}: ${changes.is_active === false ? 'إيقاف' : `تعديل ${Object.keys(changes).join('، ')}`}`,
    details: Object.fromEntries(Object.keys(changes).map((key) => [key, { before: coupon[key as keyof Coupon], after: updated[key as keyof Coupon] }])),
  });
  return { ok: true, value: updated };
}
