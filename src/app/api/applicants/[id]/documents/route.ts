import { NextRequest, NextResponse } from 'next/server';
import { withoutCredentials } from '@/lib/repository';
import { documentViewsOf, uploadApplicantDocument } from '@/lib/documents-server';
import { BodyTooLarge, readMultipartForm } from '@/lib/http/request-guards';
import { MAX_UPLOAD_BYTES } from '@/lib/uploads/limits';
import { requireStaffApplicant } from '@/lib/staff/session';

export const dynamic = 'force-dynamic';

/*
 * The hiring team's view of an applicant's identity documents. Both methods need a team session with
 * applicants.documents, and the applicant must belong to the signed-in member's company (the
 * applicant's own uploads go through /api/track/documents with their tracking token instead).
 */

/** GET — current documents with fresh 15-minute links. */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireStaffApplicant(req, 'applicants.documents', params.id);
  if (!auth.ok) return auth.response;
  return NextResponse.json({ documents: documentViewsOf(auth.applicant) }, { headers: { 'Cache-Control': 'private, no-store' } });
}

/** POST (multipart: type, date, file) — upload or replace one document on the applicant's behalf. */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  // requireStaff already refused cross-site posts; the body is read only for an authorized caller.
  const auth = await requireStaffApplicant(req, 'applicants.documents', params.id);
  if (!auth.ok) return auth.response;

  let form: FormData;
  try {
    form = await readMultipartForm(req, MAX_UPLOAD_BYTES + 64 * 1024);
  } catch (error) {
    if (error instanceof BodyTooLarge) return NextResponse.json({ error: 'حجم الملف أكبر من 8 ميجابايت' }, { status: 413 });
    return NextResponse.json({ error: 'طلب غير صالح' }, { status: 400 });
  }

  const outcome = await uploadApplicantDocument(form, auth.applicant, 'vendor');
  if (!outcome.ok) return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  return NextResponse.json({ applicant: withoutCredentials(outcome.applicant), document: outcome.view }, { status: 201 });
}
