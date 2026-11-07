import { NextRequest, NextResponse } from 'next/server';
import { badRequest, fieldError, notFound, readJson } from '@/lib/http/json';
import { requireAdminTenant } from '@/lib/platform/session';
import { readDateOnly, readReason } from '@/lib/platform/rules';
import { operatorActor } from '@/lib/platform/service';
import { clearTenantOverride, setTenantOverride } from '@/lib/platform/tenants';
import { isEntitlementKey } from '@/lib/platform/entitlements';
import { asRecord, refused } from '@/lib/platform/http';

/** PUT { value, reason, expires_on? } (entitlements.manage): set the override (true/false, a number, or null = unlimited). */
export async function PUT(req: NextRequest, { params }: { params: { id: string; key: string } }) {
  const auth = await requireAdminTenant(req, 'entitlements.manage', params.id);
  if (!auth.ok) return auth.response;
  if (!isEntitlementKey(params.key)) return notFound('ميزة غير معروفة');
  const body = asRecord(await readJson(req));
  if (!('value' in body)) return badRequest('القيمة مطلوبة', { field: 'value' });
  const reason = readReason(body.reason);
  if (!reason.ok) return fieldError(reason.error);
  let expiresAt: string | null = null;
  if (body.expires_on) {
    const day = readDateOnly(body.expires_on);
    if (!day) return badRequest('تاريخ انتهاء غير صالح', { field: 'expires_on' });
    expiresAt = new Date(Date.parse(day) + 24 * 60 * 60 * 1000).toISOString();
  }
  const outcome = await setTenantOverride(operatorActor(auth.session.admin), auth.vendor, params.key, body.value, reason.value, expiresAt);
  return outcome.ok ? NextResponse.json({ ok: true }) : refused(outcome);
}

/** DELETE { reason } (entitlements.manage): back to the plan's value. */
export async function DELETE(req: NextRequest, { params }: { params: { id: string; key: string } }) {
  const auth = await requireAdminTenant(req, 'entitlements.manage', params.id);
  if (!auth.ok) return auth.response;
  if (!isEntitlementKey(params.key)) return notFound('ميزة غير معروفة');
  const reason = readReason(asRecord(await readJson(req)).reason);
  if (!reason.ok) return fieldError(reason.error);
  const outcome = await clearTenantOverride(operatorActor(auth.session.admin), auth.vendor, params.key, reason.value);
  return outcome.ok ? NextResponse.json({ ok: true }) : refused(outcome);
}
