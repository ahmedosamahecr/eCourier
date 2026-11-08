import { NextRequest } from 'next/server';
import { readJson } from '@/lib/http/json';
import { requireAdmin } from '@/lib/platform/session';
import { operatorActor } from '@/lib/platform/service';
import { asRecord } from '@/lib/platform/http';
import { SETTINGS_FIELDS } from '@/lib/site/schema';
import { firstProblem, validateFields } from '@/lib/site/validate';
import { editDraft } from '@/lib/site/service';
import { draftAnswer, siteRefused } from '@/lib/site/http';

/** PUT /api/admin/site/settings { settings, revision } (site.manage): the global settings of the draft. */
export async function PUT(req: NextRequest) {
  const auth = await requireAdmin(req, 'site.manage');
  if (!auth.ok) return auth.response;
  const body = asRecord(await readJson(req));
  const { value, errors } = validateFields(SETTINGS_FIELDS, body.settings);
  const problem = firstProblem(errors);
  if (problem) return siteRefused({ status: 400, error: problem.message, field: problem.field, errors });
  const outcome = await editDraft(operatorActor(auth.session.admin), body.revision, (draft) => ({ ok: true, value: { ...draft, settings: value } }));
  return outcome.ok ? draftAnswer(outcome.value) : siteRefused(outcome);
}
