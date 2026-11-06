import { MAX_UPLOAD_BYTES, type UploadErrorCode } from './limits';

/** Browser-side upload helpers. Every check here is repeated on the server. */

const IMAGE_MAX_EDGE = 2560;
const JPEG_QUALITY = 0.85;
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

/** A friendly early check on the file as picked (images are compressed afterwards, so only PDFs are size-checked here). */
export function precheckFile(file: File): UploadErrorCode | null {
  if (file.size === 0) return 'empty';
  if (file.type && !file.type.startsWith('image/') && !ACCEPTED_TYPES.includes(file.type)) return 'type';
  if (!file.type.startsWith('image/') && file.size > MAX_UPLOAD_BYTES) return 'tooLarge';
  return null;
}

/**
 * Re-encodes a photo as JPEG: upright from its EXIF orientation, at most 2560 px on the long side,
 * transparency on white. The new file carries no EXIF (no GPS location, no camera serial), and a
 * 6 MB phone photo usually becomes ~500 KB. Falls back to the original file when the browser cannot
 * decode it (the server then decides).
 */
export async function prepareImage(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || typeof createImageBitmap !== 'function') return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, IMAGE_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) {
      bitmap.close();
      return file;
    }
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
    if (!blob) return file;
    const base = file.name.replace(/\.[^.]+$/, '') || 'document';
    return new File([blob], `${base}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
  } catch {
    return file;
  }
}

export interface FormPostResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
}

/** POSTs multipart form data with upload progress (fetch cannot report upload progress). */
export function postFormWithProgress<T>(
  url: string,
  body: FormData,
  onProgress?: (fraction: number) => void
): Promise<FormPostResult<T>> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.open('POST', url);
    request.responseType = 'json';
    request.timeout = 120_000;
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) onProgress(event.loaded / event.total);
    };
    request.onload = () =>
      resolve({
        ok: request.status >= 200 && request.status < 300,
        status: request.status,
        data: (request.response ?? null) as T | null,
      });
    request.onerror = () => resolve({ ok: false, status: 0, data: null });
    request.ontimeout = () => resolve({ ok: false, status: 0, data: null });
    request.send(body);
  });
}
