import { NextRequest } from 'next/server';
import { readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { operatorActor } from '@/lib/platform/service';
import { asRecord } from '@/lib/platform/http';
import { readPagePatch, removePage, updatePage } from '@/lib/site/operations';
import { editDraft } from '@/lib/site/service';
import { draftAnswer, siteRefused } from '@/lib/site/http';

type Params = { params: { pageId: string } };

/** PATCH { title?, nav_label?, slug?, show_in_nav?, visible?, seo_title?, seo_description?, revision } (site.manage). */
export async function PATCH(req: NextRequest, { params }: Params) {
  const auth = await requireAdmin(req, 'site.manage');
  if (!auth.ok) return auth.response;
  const body = asRecord(await readJson(req));
  const patch = readPagePatch(body);
  if (!patch.ok) return siteRefused(patch);
  const outcome = await editDraft(operatorActor(auth.session.admin), body.revision, (draft) => updatePage(draft, params.pageId, patch.value));
  return outcome.ok ? draftAnswer(outcome.value) : siteRefused(outcome);
}

/** DELETE { revision } (site.manage): custom pages only. */
export async function DELETE(req: NextRequest, { params }: Params) {
  const auth = await requireAdmin(req, 'site.manage');
  if (!auth.ok) return auth.response;
  const body = asRecord(await readJson(req));
  const outcome = await editDraft(operatorActor(auth.session.admin), body.revision, (draft) => removePage(draft, params.pageId));
  return outcome.ok ? draftAnswer(outcome.value) : siteRefused(outcome);
}
