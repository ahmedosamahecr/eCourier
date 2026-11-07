/**
 * The reusable entitlement check (design.md §6.2, D6). Any later task that enforces plans in
 * /dashboard calls getTenantEntitlements(vendorId) and answers a refusal with planLimitResponse(key).
 */
import { NextResponse } from 'next/server';
import { getEntitlementOverrides, getPlanById, getVendorSubscription } from '@/lib/repository';
import { entitlementChecker, entitlementDefinition, resolveEntitlements, type EntitlementChecker, type EntitlementKey, type ResolvedEntitlement } from './entitlements';

export interface TenantEntitlements extends EntitlementChecker {
  resolved: ResolvedEntitlement[];
  plan_id: string | null;
}

/** Subscription → plan → active overrides → resolveEntitlements. A tenant without a plan gets the permissive defaults. */
export async function getTenantEntitlements(vendorId: string, now = Date.now()): Promise<TenantEntitlements> {
  const sub = await getVendorSubscription(vendorId);
  const plan = sub ? await getPlanById(sub.plan_id) : null;
  const resolved = resolveEntitlements(plan?.entitlements ?? null, await getEntitlementOverrides(vendorId), now);
  return { resolved, plan_id: plan?.id ?? null, ...entitlementChecker(resolved) };
}

/** One answer for a route that hits a limit or asks for a feature outside the plan. */
export function planLimitResponse(key: EntitlementKey): NextResponse {
  const def = entitlementDefinition(key);
  const error = def.kind === 'feature' ? `«${def.label}» غير متاحة في باقتك الحالية` : `وصلت للحد الأقصى من «${def.label}» في باقتك الحالية`;
  return NextResponse.json({ error, code: 'plan_limit', key }, { status: 403 });
}
