import { NextRequest, NextResponse } from 'next/server';
import { getPlanById } from '@/lib/repository';
import { badRequest, fieldError, notFound, readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { readPlanInput, readReason } from '@/lib/platform/rules';
import { operatorActor } from '@/lib/platform/service';
import { deletePlanEntry, updatePlanEntry } from '@/lib/platform/catalog';
import { asRecord, refused } from '@/lib/platform/http';

/**
 * PATCH (catalog.manage) { any plan field except code, is_archived?, reason? }. A reason is required to
 * archive, and to change the entitlements of a plan that tenants are on (they change at once).
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin(req, 'catalog.manage');
  if (!auth.ok) return auth.response;
  const plan = await getPlanById(params.id);
  if (!plan) return notFound('الباقة غير موجودة');
  const body = asRecord(await readJson(req));
  const { reason: rawReason, is_archived: archived, ...fields } = body;
  const read = readPlanInput(fields, true);
  if (!read.ok) return fieldError(read.error);
  if (archived !== undefined && typeof archived !== 'boolean') return badRequest('قيمة غير صالحة', { field: 'is_archived' });
  let reason: string | null = null;
  if (rawReason !== undefined && rawReason !== '') {
    const readR = readReason(rawReason);
    if (!readR.ok) return fieldError(readR.error);
    reason = readR.value;
  }
  const outcome = await updatePlanEntry(operatorActor(auth.session.admin), plan, { ...read.value, ...(archived === undefined ? {} : { is_archived: archived }) }, reason);
  return outcome.ok ? NextResponse.json({ plan: outcome.value }) : refused(outcome);
}

/** DELETE { reason } (catalog.manage): only for a plan nothing references; otherwise 409 (archive it). */
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin(req, 'catalog.manage');
  if (!auth.ok) return auth.response;
  const plan = await getPlanById(params.id);
  if (!plan) return notFound('الباقة غير موجودة');
  const reason = readReason(asRecord(await readJson(req)).reason);
  if (!reason.ok) return fieldError(reason.error);
  const outcome = await deletePlanEntry(operatorActor(auth.session.admin), plan, reason.value);
  return outcome.ok ? NextResponse.json({ ok: true }) : refused(outcome);
}
