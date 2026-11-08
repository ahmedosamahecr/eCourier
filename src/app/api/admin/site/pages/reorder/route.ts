import { NextRequest } from 'next/server';
import { readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { operatorActor } from '@/lib/platform/service';
import { asRecord } from '@/lib/platform/http';
import { reorderPages } from '@/lib/site/operations';
import { editDraft } from '@/lib/site/service';
import { draftAnswer, siteRefused } from '@/lib/site/http';

/** POST /api/admin/site/pages/reorder { order: pageId[], revision } (site.manage): menu and list order. */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, 'site.manage');
  if (!auth.ok) return auth.response;
  const body = asRecord(await readJson(req));
  const outcome = await editDraft(operatorActor(auth.session.admin), body.revision, (draft) => reorderPages(draft, body.order));
  return outcome.ok ? draftAnswer(outcome.value) : siteRefused(outcome);
}
