import { NextRequest } from 'next/server';
import { readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { operatorActor } from '@/lib/platform/service';
import { asRecord } from '@/lib/platform/http';
import { discardDraft } from '@/lib/site/service';
import { draftAnswer, siteRefused } from '@/lib/site/http';

/** POST { revision } (site.manage): the draft goes back to the published content. Audited. */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, 'site.manage');
  if (!auth.ok) return auth.response;
  const body = asRecord(await readJson(req));
  const outcome = await discardDraft(operatorActor(auth.session.admin), body.revision);
  return outcome.ok ? draftAnswer(outcome.value) : siteRefused(outcome);
}
