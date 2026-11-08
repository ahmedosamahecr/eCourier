import { NextRequest } from 'next/server';
import { readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { operatorActor } from '@/lib/platform/service';
import { asRecord } from '@/lib/platform/http';
import { addSection } from '@/lib/site/operations';
import { newSiteId } from '@/lib/site/store';
import { editDraft } from '@/lib/site/service';
import { draftAnswer, siteRefused } from '@/lib/site/http';

/** POST { type, revision } (site.manage): a new section with sample content, at the end of the page. */
export async function POST(req: NextRequest, { params }: { params: { pageId: string } }) {
  const auth = await requireAdmin(req, 'site.manage');
  if (!auth.ok) return auth.response;
  const body = asRecord(await readJson(req));
  const id = newSiteId('sec');
  const outcome = await editDraft(operatorActor(auth.session.admin), body.revision, (draft) => {
    const added = addSection(draft, params.pageId, body.type, id);
    return added.ok ? { ok: true, value: added.value.content } : added;
  });
  return outcome.ok ? draftAnswer(outcome.value, { section_id: id }, 201) : siteRefused(outcome);
}
