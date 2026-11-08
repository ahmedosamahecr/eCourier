import { NextRequest, NextResponse } from 'next/server';
import { readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { operatorActor } from '@/lib/platform/service';
import { asRecord } from '@/lib/platform/http';
import { updateLeadStatus } from '@/lib/site/service';
import { siteRefused } from '@/lib/site/http';

/** PATCH { status: new | contacted | closed } (site.manage). Audited when the status changes. */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin(req, 'site.manage');
  if (!auth.ok) return auth.response;
  const outcome = await updateLeadStatus(operatorActor(auth.session.admin), params.id, asRecord(await readJson(req)).status);
  return outcome.ok ? NextResponse.json({ lead: outcome.value }) : siteRefused(outcome);
}
