import { NextRequest, NextResponse } from 'next/server';
import { addNote, getNotesByApplicant } from '@/lib/repository';
import { badRequest, readJson } from '@/lib/http/json';
import { requireStaffApplicant } from '@/lib/staff/session';

const MESSAGE_MAX = 2000;

/** GET /api/applicants/[id]/notes (applicants.manage) → internal notes and messages to the applicant. */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireStaffApplicant(req, 'applicants.manage', params.id);
  if (!auth.ok) return auth.response;
  return NextResponse.json(await getNotesByApplicant(auth.applicant.id));
}

/**
 * POST /api/applicants/[id]/notes { message, isPublic } (applicants.manage). The author is the
 * signed-in member: author fields in the body are ignored.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireStaffApplicant(req, 'applicants.manage', params.id);
  if (!auth.ok) return auth.response;

  const body = (await readJson(req)) as { message?: unknown; isPublic?: unknown } | null;
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message) return badRequest('اكتب نص الملاحظة');
  if (message.length > MESSAGE_MAX) return badRequest('الملاحظة أطول من المسموح');
  const isPublic = body?.isPublic === true;

  const { supervisor } = auth.session;
  const note = await addNote(auth.applicant.id, supervisor.is_owner ? 'vendor' : 'supervisor', supervisor.id, supervisor.name, message, isPublic);
  return NextResponse.json(note, { status: 201 });
}
