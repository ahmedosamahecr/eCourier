import { NextRequest, NextResponse } from 'next/server';
import { fieldError, readJson } from '@/lib/http/json';
import { requireAdminTenant } from '@/lib/platform/session';
import { readReason } from '@/lib/platform/rules';
import { operatorActor } from '@/lib/platform/service';
import { updateTenantProfile } from '@/lib/platform/tenants';
import { asRecord, refused } from '@/lib/platform/http';

const FIELDS = ['company_name', 'slug', 'theme_color', 'owner_name', 'email', 'phone'];

/**
 * PATCH /api/admin/tenants/[id]/profile { company_name?, slug?, theme_color?, owner_name?, email?, phone?, reason }
 * (tenants.manage): the platform's emergency override of what the tenant edits in /dashboard/settings.
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdminTenant(req, 'tenants.manage', params.id);
  if (!auth.ok) return auth.response;
  const body = asRecord(await readJson(req));
  const reason = readReason(body.reason);
  if (!reason.ok) return fieldError(reason.error);
  const patch = Object.fromEntries(Object.entries(body).filter(([key]) => FIELDS.includes(key)));
  const outcome = await updateTenantProfile(operatorActor(auth.session.admin), auth.vendor, patch, reason.value);
  if (!outcome.ok) return refused(outcome);
  return NextResponse.json({ vendor: outcome.value });
}
