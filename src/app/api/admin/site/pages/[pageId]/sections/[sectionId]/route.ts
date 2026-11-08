import { NextRequest } from 'next/server';
import { readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { operatorActor } from '@/lib/platform/service';
import { asRecord } from '@/lib/platform/http';
import { sectionDefinition } from '@/lib/site/schema';
import { firstProblem, validateFields } from '@/lib/site/validate';
import { duplicateSection, moveSection, removeSection, updateSection } from '@/lib/site/operations';
import { newSiteId } from '@/lib/site/store';
import { editDraft } from '@/lib/site/service';
import { draftAnswer, siteRefused } from '@/lib/site/http';

type Params = { params: { pageId: string; sectionId: string } };

/** PUT { data?, visible?, revision } (site.manage): data is validated against the section type's schema. */
export async function PUT(req: NextRequest, { params }: Params) {
  const auth = await requireAdmin(req, 'site.manage');
  if (!auth.ok) return auth.response;
  const body = asRecord(await readJson(req));
  if ('visible' in body && typeof body.visible !== 'boolean') return siteRefused({ status: 400, error: 'قيمة غير صالحة', field: 'visible' });
  const outcome = await editDraft(operatorActor(auth.session.admin), body.revision, (draft) => {
    const section = draft.pages.find((p) => p.id === params.pageId)?.sections.find((s) => s.id === params.sectionId);
    if (!section) return { ok: false, status: 404, error: 'السكشن غير موجود' };
    let data;
    if ('data' in body) {
      const { value, errors } = validateFields(sectionDefinition(section.type).fields, body.data);
      const problem = firstProblem(errors);
      if (problem) return { ok: false, status: 400, error: problem.message, field: problem.field, errors };
      data = value;
    }
    return updateSection(draft, params.pageId, params.sectionId, { data, visible: body.visible as boolean | undefined });
  });
  return outcome.ok ? draftAnswer(outcome.value) : siteRefused(outcome);
}

/** POST { action: up | down | duplicate, revision } (site.manage). */
export async function POST(req: NextRequest, { params }: Params) {
  const auth = await requireAdmin(req, 'site.manage');
  if (!auth.ok) return auth.response;
  const body = asRecord(await readJson(req));
  const copyId = newSiteId('sec');
  const outcome = await editDraft(operatorActor(auth.session.admin), body.revision, (draft) => {
    if (body.action === 'up' || body.action === 'down') return moveSection(draft, params.pageId, params.sectionId, body.action);
    if (body.action === 'duplicate') {
      const copied = duplicateSection(draft, params.pageId, params.sectionId, copyId);
      return copied.ok ? { ok: true, value: copied.value.content } : copied;
    }
    return { ok: false, status: 400, error: 'إجراء غير معروف', field: 'action' };
  });
  return outcome.ok ? draftAnswer(outcome.value, body.action === 'duplicate' ? { section_id: copyId } : {}) : siteRefused(outcome);
}

/** DELETE { revision } (site.manage). */
export async function DELETE(req: NextRequest, { params }: Params) {
  const auth = await requireAdmin(req, 'site.manage');
  if (!auth.ok) return auth.response;
  const body = asRecord(await readJson(req));
  const outcome = await editDraft(operatorActor(auth.session.admin), body.revision, (draft) => removeSection(draft, params.pageId, params.sectionId));
  return outcome.ok ? draftAnswer(outcome.value) : siteRefused(outcome);
}
