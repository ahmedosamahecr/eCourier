import { NextRequest } from 'next/server';
import { readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { operatorActor } from '@/lib/platform/service';
import { asRecord } from '@/lib/platform/http';
import { addPage } from '@/lib/site/operations';
import { newSiteId } from '@/lib/site/store';
import { editDraft } from '@/lib/site/service';
import { draftAnswer, siteRefused } from '@/lib/site/http';

/** POST /api/admin/site/pages { title, slug, revision } (site.manage): a custom page, hidden from the menu. */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, 'site.manage');
  if (!auth.ok) return auth.response;
  const body = asRecord(await readJson(req));
  const ids = { page: newSiteId('pg'), header: newSiteId('sec'), body: newSiteId('sec') };
  const outcome = await editDraft(operatorActor(auth.session.admin), body.revision, (draft) => {
    const added = addPage(draft, { title: body.title, slug: body.slug }, ids);
    return added.ok ? { ok: true, value: added.value.content } : added;
  });
  return outcome.ok ? draftAnswer(outcome.value, { page_id: ids.page }, 201) : siteRefused(outcome);
}
