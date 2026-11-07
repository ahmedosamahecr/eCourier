import { NextRequest, NextResponse } from 'next/server';
import { fieldError, readJson } from '@/lib/http/json';
import { requireAdminTenant } from '@/lib/platform/session';
import { readReason } from '@/lib/platform/rules';
import { recordSupportStart, setSupportCookie } from '@/lib/platform/support';
import { asRecord } from '@/lib/platform/http';

/**
 * POST /api/admin/tenants/[id]/impersonate { reason } (tenants.impersonate) → starts a 30-minute,
 * read-only support session on this tenant's /dashboard. Logged with its reason.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdminTenant(req, 'tenants.impersonate', params.id);
  if (!auth.ok) return auth.response;
  const reason = readReason(asRecord(await readJson(req)).reason);
  if (!reason.ok) return fieldError(reason.error);
  await recordSupportStart(auth.session.admin, auth.vendor, reason.value);
  const res = NextResponse.json({ ok: true, redirect: '/dashboard' });
  setSupportCookie(res, auth.session.admin, auth.vendor.id);
  return res;
}
