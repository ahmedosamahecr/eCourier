import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminById, withoutAdminCredentials } from '@/lib/repository';
import { fieldError, notFound, readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { readReason } from '@/lib/platform/rules';
import { operatorActor, resetOperatorPassword } from '@/lib/platform/service';

/**
 * POST /api/admin/operators/[id]/password { reason } (operators.manage) → a new one-time password for
 * another operator, returned exactly once. The new hash ends every session that operator had.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin(req, 'operators.manage');
  if (!auth.ok) return auth.response;
  const target = await getSuperAdminById(params.id);
  if (!target) return notFound('المشغّل غير موجود');

  const body = (await readJson(req)) as { reason?: unknown } | null;
  const reason = readReason(body?.reason);
  if (!reason.ok) return fieldError(reason.error);
  const outcome = await resetOperatorPassword(operatorActor(auth.session.admin), target, reason.value);
  if (!outcome.ok) return NextResponse.json({ error: outcome.error, field: outcome.field }, { status: outcome.status });
  return NextResponse.json({ operator: withoutAdminCredentials(outcome.value.operator), initial_password: outcome.value.password });
}
