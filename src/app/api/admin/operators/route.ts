import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdmins, withoutAdminCredentials } from '@/lib/repository';
import { fieldError, readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { readNewOperator } from '@/lib/platform/rules';
import { createOperator, operatorActor } from '@/lib/platform/service';

/** GET /api/admin/operators (operators.manage) → every operator, without password hashes. */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'operators.manage');
  if (!auth.ok) return auth.response;
  const operators = await getSuperAdmins();
  return NextResponse.json({ operators: operators.map(withoutAdminCredentials) });
}

/**
 * POST /api/admin/operators { name, email, role } (operators.manage) → a new operator with a
 * one-time password, returned exactly once and changed on first sign-in.
 */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, 'operators.manage');
  if (!auth.ok) return auth.response;
  const read = readNewOperator(await readJson(req));
  if (!read.ok) return fieldError(read.error);

  const outcome = await createOperator(operatorActor(auth.session.admin), read.value);
  if (!outcome.ok) return NextResponse.json({ error: outcome.error, field: outcome.field }, { status: outcome.status });
  return NextResponse.json({ operator: withoutAdminCredentials(outcome.value.operator), initial_password: outcome.value.password }, { status: 201 });
}
