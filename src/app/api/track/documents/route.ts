import { NextRequest, NextResponse } from 'next/server';
import { addNote, getApplicantById } from '@/lib/repository';
import { documentMeta, isDocumentCode } from '@/lib/documents';
import { uploadApplicantDocument } from '@/lib/documents-server';
import { BodyTooLarge, isSameOriginRequest, readMultipartForm } from '@/lib/http/request-guards';
import { APPLICANT_SESSION_TTL_SECONDS, verifyApplicantToken } from '@/lib/security/signing';
import { MAX_UPLOAD_BYTES } from '@/lib/uploads/limits';
import { readPortalApplicant } from '@/lib/portal/session';

/**
 * POST /api/track/documents (multipart: token, type, date, file) — the applicant uploads or replaces
 * one document from the tracking portal. The token comes from the portal login and expires after
 * 2 hours. Each upload leaves an internal note so the hiring team sees it in the applicant's file.
 */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: 'طلب غير مسموح' }, { status: 403 });

  let form: FormData;
  try {
    form = await readMultipartForm(req, MAX_UPLOAD_BYTES + 64 * 1024);
  } catch (error) {
    if (error instanceof BodyTooLarge) return NextResponse.json({ error: 'حجم الملف أكبر من 8 ميجابايت' }, { status: 413 });
    return NextResponse.json({ error: 'طلب غير صالح' }, { status: 400 });
  }

  // Two callers: the tracking page (short-lived token in the form) and the courier portal (cookie).
  const applicantId = verifyApplicantToken(String(form.get('token') ?? ''));
  const applicant = applicantId ? await getApplicantById(applicantId) : await readPortalApplicant(req);
  if (!applicant) {
    return NextResponse.json({ error: 'انتهت جلستك. سجّل الدخول مرة أخرى.', code: 'session' }, { status: 401 });
  }
  if (applicant.status === 'rejected') {
    return NextResponse.json({ error: 'لا يمكن رفع مستندات لطلب مغلق' }, { status: 409 });
  }

  const outcome = await uploadApplicantDocument(form, applicant, 'applicant', APPLICANT_SESSION_TTL_SECONDS);
  if (!outcome.ok) return NextResponse.json({ error: outcome.error }, { status: outcome.status });

  const type = form.get('type');
  if (isDocumentCode(type)) {
    await addNote(
      applicant.id,
      'applicant',
      applicant.id,
      applicant.full_name,
      `رفع المتقدم «${documentMeta(type).label}» من بوابة المتابعة.`,
      false
    );
  }
  return NextResponse.json({ document: outcome.view }, { status: 201 });
}
