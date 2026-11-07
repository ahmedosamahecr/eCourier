import { NextRequest, NextResponse } from 'next/server';
import { requireAdminTenant } from '@/lib/platform/session';
import { getTenantEntitlements } from '@/lib/platform/entitlements-server';

/** GET (platform.view) → every entitlement with its effective value, plan value, override and source. */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdminTenant(req, 'platform.view', params.id);
  if (!auth.ok) return auth.response;
  const entitlements = await getTenantEntitlements(auth.vendor.id);
  return NextResponse.json({ plan_id: entitlements.plan_id, entitlements: entitlements.resolved }, { headers: { 'Cache-Control': 'no-store' } });
}
