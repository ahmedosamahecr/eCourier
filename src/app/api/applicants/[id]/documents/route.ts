import { NextRequest, NextResponse } from 'next/server';
import { getApplicantById, withoutCredentials } from '@/lib/repository';
import { documentViewsOf, uploadApplicantDocument } from '@/lib/documents-server';
import { BodyTooLarge, isSameOriginRequest, readMultipartForm } from '@/lib/http/request-guards';
import { MAX_UPLOAD_BYTES } from '@/lib/uploads/limits';

export const dynamic = 'force-dynamic';

/*
 * The hiring team's view of an applicant's documents. Like the other dashboard routes in this demo it
 * has no sign-in yet (a single demo company); when vendor auth lands, check the session and that the
 * applicant belongs to the signed-in company here.
 */

/** GET — current documents with fresh 15-minute links. */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const applicant = await getApplicantById(params.id);
  if (!applicant) return NextResponse.json({ error: 'المتقدم غير موجود' }, { status: 404 });
  return NextResponse.json(
    { documents: documentViewsOf(applicant) },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}

/** POST (multipart: type, date, file) — upload or replace one document on the applicant's behalf. */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: 'طلب غير مسموح' }, { status: 403 });

  let form: FormData;
  try {
    form = await readMultipartForm(req, MAX_UPLOAD_BYTES + 64 * 1024);
  } catch (error) {
    if (error instanceof BodyTooLarge) return NextResponse.json({ error: 'حجم الملف أكبر من 8 ميجابايت' }, { status: 413 });
    return NextResponse.json({ error: 'طلب غير صالح' }, { status: 400 });
  }

  const applicant = await getApplicantById(params.id);
  if (!applicant) return NextResponse.json({ error: 'المتقدم غير موجود' }, { status: 404 });

  const outcome = await uploadApplicantDocument(form, applicant, 'vendor');
  if (!outcome.ok) return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  return NextResponse.json({ applicant: withoutCredentials(outcome.applicant), document: outcome.view }, { status: 201 });
}
