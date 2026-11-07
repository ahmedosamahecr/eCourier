import { NextRequest, NextResponse } from 'next/server';
import { getPaymentsByVendor } from '@/lib/repository';
import { fieldError, readJson } from '@/lib/http/json';
import { requireAdminTenant } from '@/lib/platform/session';
import { readPaymentInput } from '@/lib/platform/rules';
import { operatorActor } from '@/lib/platform/service';
import { applyPayment } from '@/lib/platform/tenants';
import { refused } from '@/lib/platform/http';

/** GET (platform.view) → the tenant's payment history, newest first. */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdminTenant(req, 'platform.view', params.id);
  if (!auth.ok) return auth.response;
  const payments = (await getPaymentsByVendor(auth.vendor.id)).sort((a, b) => Date.parse(b.paid_at) - Date.parse(a.paid_at));
  return NextResponse.json({ payments });
}

/**
 * POST (billing.manage) { kind: payment | failure, amount_piasters, payment_method, paid_on, reference?, note?, extend? }.
 * A payment with `extend` (default) activates the subscription for one more period.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdminTenant(req, 'billing.manage', params.id);
  if (!auth.ok) return auth.response;
  const read = readPaymentInput(await readJson(req), Date.now());
  if (!read.ok) return fieldError(read.error);
  const outcome = await applyPayment(operatorActor(auth.session.admin), auth.vendor, read.value);
  if (!outcome.ok) return refused(outcome);
  return NextResponse.json({ payment: outcome.value }, { status: 201 });
}
