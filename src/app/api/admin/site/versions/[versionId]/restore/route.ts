import { NextRequest } from 'next/server';
import { readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { operatorActor } from '@/lib/platform/service';
import { asRecord } from '@/lib/platform/http';
import { restoreVersion } from '@/lib/site/service';
import { draftAnswer, siteRefused } from '@/lib/site/http';

/** POST { revision } (site.manage): copies a published version into the draft (publish it to go live). */
export async function POST(req: NextRequest, { params }: { params: { versionId: string } }) {
  const auth = await requireAdmin(req, 'site.manage');
  if (!auth.ok) return auth.response;
  const body = asRecord(await readJson(req));
  const outcome = await restoreVersion(operatorActor(auth.session.admin), body.revision, params.versionId);
  return outcome.ok ? draftAnswer(outcome.value) : siteRefused(outcome);
}
