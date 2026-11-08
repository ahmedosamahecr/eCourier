import type { Applicant, ApplicantDocument, DocumentTypeCode, DocumentUploader, DocumentView } from '@/types';
import { cairoToday } from './egypt/national-id';
import { documentDateError, documentMeta, documentRequirement, isDocumentCode } from './documents';
import { setApplicantDocument } from './repository';
import { deleteFile, putFile, StorageFull } from './storage';
import { signedFileUrl } from './security/signing';
import { processUploadedFile, UploadRejected, type ProcessedUpload } from './uploads/process';
import { UPLOAD_ERROR_MESSAGES } from './uploads/limits';

/** Server-only document helpers: views with signed links, and one checked upload. */

export function toDocumentView(type: DocumentTypeCode, record: ApplicantDocument, ttlSeconds?: number): DocumentView {
  return {
    type,
    url: record.file_id ? signedFileUrl(record.file_id, ttlSeconds) : null,
    sample: record.file_id === null,
    mime_type: record.mime_type,
    size_bytes: record.size_bytes,
    original_name: record.original_name,
    uploaded_at: record.uploaded_at,
    uploaded_by: record.uploaded_by,
    expires_on: record.expires_on,
    issued_on: record.issued_on,
  };
}

export function documentViewsOf(applicant: Applicant, ttlSeconds?: number): DocumentView[] {
  return Object.entries(applicant.documents).flatMap(([type, record]) =>
    record && isDocumentCode(type) ? [toDocumentView(type, record, ttlSeconds)] : []
  );
}

export function documentRecord(
  processed: ProcessedUpload,
  fileId: string,
  uploadedBy: DocumentUploader,
  dates: { expires_on: string | null; issued_on: string | null }
): ApplicantDocument {
  return {
    file_id: fileId,
    mime_type: processed.mimeType,
    size_bytes: processed.bytes.byteLength,
    original_name: processed.originalName,
    uploaded_at: new Date().toISOString(),
    uploaded_by: uploadedBy,
    ...dates,
  };
}

/** The expiry/issue date fields for a document type from a submitted date (already validated). */
export function datesFor(type: DocumentTypeCode, date: string): { expires_on: string | null; issued_on: string | null } {
  const kind = documentMeta(type).dateKind;
  return { expires_on: kind === 'expiry' ? date : null, issued_on: kind === 'issue' ? date : null };
}

export type UploadOutcome =
  | { ok: true; applicant: Applicant; view: DocumentView }
  | { ok: false; status: number; error: string };

/**
 * One document from a multipart form (`type`, `date`, `file`) for an existing applicant: the type must
 * apply to the applicant's vehicle, the date must be valid for the type, and the file passes the
 * upload checks. Replacing a document deletes the previous file.
 */
export async function uploadApplicantDocument(
  form: FormData,
  applicant: Applicant,
  uploadedBy: DocumentUploader,
  ttlSeconds?: number
): Promise<UploadOutcome> {
  const type = form.get('type');
  if (!isDocumentCode(type) || documentRequirement(type, applicant.vehicle_type) === 'hidden') {
    return { ok: false, status: 400, error: 'نوع المستند غير مطلوب لهذا المتقدم' };
  }
  const date = String(form.get('date') ?? '');
  const dateError = documentDateError(documentMeta(type).dateKind, date, cairoToday());
  if (dateError) return { ok: false, status: 400, error: dateError };

  let processed: ProcessedUpload;
  try {
    processed = await processUploadedFile(form.get('file'));
  } catch (error) {
    if (error instanceof UploadRejected) {
      return { ok: false, status: error.code === 'tooLarge' ? 413 : 415, error: UPLOAD_ERROR_MESSAGES[error.code] };
    }
    throw error;
  }

  let fileId: string;
  try {
    fileId = await putFile(processed.bytes, processed.mimeType);
  } catch (error) {
    if (error instanceof StorageFull) return { ok: false, status: 507, error: UPLOAD_ERROR_MESSAGES.storageFull };
    throw error;
  }

  const record = documentRecord(processed, fileId, uploadedBy, datesFor(type, date));
  const result = await setApplicantDocument(applicant.id, type, record);
  if (!result) {
    await deleteFile(fileId);
    return { ok: false, status: 404, error: 'المتقدم غير موجود' };
  }
  await deleteFile(result.replaced?.file_id);
  return { ok: true, applicant: result.applicant, view: toDocumentView(type, record, ttlSeconds) };
}
