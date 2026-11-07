import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminById, withoutAdminCredentials } from '@/lib/repository';
import { fieldError, notFound, readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { readOperatorPatch } from '@/lib/platform/rules';
import { operatorActor, updateOperator } from '@/lib/platform/service';

/**
 * PATCH /api/admin/operators/[id] { name?, role?, is_active?, reason? } (operators.manage). A reason
 * is required when role or access changes; nobody changes their own access, and at least one active
 * super_admin remains.
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin(req, 'operators.manage');
  if (!auth.ok) return auth.response;
  const target = await getSuperAdminById(params.id);
  if (!target) return notFound('المشغّل غير موجود');

  const read = readOperatorPatch(await readJson(req));
  if (!read.ok) return fieldError(read.error);
  const outcome = await updateOperator(operatorActor(auth.session.admin), target, read.value.patch, read.value.reason);
  if (!outcome.ok) return NextResponse.json({ error: outcome.error, field: outcome.field }, { status: outcome.status });
  return NextResponse.json(withoutAdminCredentials(outcome.value));
}
