import { MAX_UPLOAD_BYTES, type UploadErrorCode } from './limits';
import { MalformedImage, stripImageMetadata } from './sanitize';
import { sniffFileType, type SniffedType } from './sniff';

/** Server-side checks for one uploaded file. Never trusts the file name or the declared type. */

export class UploadRejected extends Error {
  constructor(readonly code: UploadErrorCode) {
    super(`upload rejected: ${code}`);
  }
}

export interface ProcessedUpload {
  bytes: Uint8Array;
  mimeType: SniffedType;
  originalName: string;
}

function safeName(name: string): string {
  // eslint-disable-next-line no-control-regex
  const clean = name.replace(/[\u0000-\u001f\u007f"\\/<>]/g, '').trim();
  return clean.slice(0, 120) || 'document';
}

/** Checks size and real type, strips image metadata. Throws UploadRejected with a user-facing code. */
export async function processUploadedFile(value: FormDataEntryValue | null): Promise<ProcessedUpload> {
  if (value === null || typeof value === 'string') throw new UploadRejected('invalid');
  if (value.size === 0) throw new UploadRejected('empty');
  if (value.size > MAX_UPLOAD_BYTES) throw new UploadRejected('tooLarge');

  const bytes = new Uint8Array(await value.arrayBuffer());
  const type = sniffFileType(bytes);
  if (type === null) throw new UploadRejected('type');
  const originalName = safeName(value.name);
  if (type === 'application/pdf') return { bytes, mimeType: type, originalName };

  try {
    return { bytes: stripImageMetadata(bytes, type), mimeType: type, originalName };
  } catch (error) {
    if (error instanceof MalformedImage) throw new UploadRejected('invalid');
    throw error;
  }
}
