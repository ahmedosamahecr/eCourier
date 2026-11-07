import { NextRequest, NextResponse } from 'next/server';
import { withoutStaffCredentials } from '@/lib/repository';
import { forbidden, readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { operatorActor } from '@/lib/platform/service';
import { provisionTenant } from '@/lib/platform/tenants';
import { asRecord, refused } from '@/lib/platform/http';

/**
 * POST /api/admin/tenants (tenants.manage + billing.manage) — the onboarding wizard's final step.
 * Provisions the tenant, its subscription, any coupon and overrides, and the owner account; the
 * owner's one-time password is returned exactly once.
 */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, 'tenants.manage');
  if (!auth.ok) return auth.response;
  if (!auth.session.permissions.has('billing.manage')) return forbidden();
  const outcome = await provisionTenant(operatorActor(auth.session.admin), asRecord(await readJson(req)));
  if (!outcome.ok) return refused(outcome);
  return NextResponse.json({ vendor: outcome.value.vendor, owner: withoutStaffCredentials(outcome.value.owner), initial_password: outcome.value.password }, { status: 201 });
}
