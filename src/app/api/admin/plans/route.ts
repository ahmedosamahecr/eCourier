import { NextRequest, NextResponse } from 'next/server';
import { getPlans } from '@/lib/repository';
import { fieldError, readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { readPlanInput, type PlanInput } from '@/lib/platform/rules';
import { operatorActor } from '@/lib/platform/service';
import { createPlanEntry } from '@/lib/platform/catalog';
import { refused } from '@/lib/platform/http';

/** GET (platform.view) → every plan, archived included. */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'platform.view');
  if (!auth.ok) return auth.response;
  return NextResponse.json({ plans: await getPlans() });
}

/** POST (catalog.manage) { code, name, description, monthly_price_piasters, annual_price_piasters, trial_days, entitlements, sort_order }. */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, 'catalog.manage');
  if (!auth.ok) return auth.response;
  const read = readPlanInput(await readJson(req), false);
  if (!read.ok) return fieldError(read.error);
  const outcome = await createPlanEntry(operatorActor(auth.session.admin), read.value as PlanInput);
  return outcome.ok ? NextResponse.json({ plan: outcome.value }, { status: 201 }) : refused(outcome);
}
