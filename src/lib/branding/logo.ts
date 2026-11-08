/**
 * Tenant logo storage, shared by the platform console (/admin) and, later, the tenant's own
 * branding panel (vendor-cms A3/A4). The file lives in private storage (src/lib/storage.ts) and is
 * served by the public GET /api/vendors/[id]/logo; `logo_url` carries the file id so every upload
 * gets a new URL (safe to cache forever). SVG is refused (the sniffer only knows JPEG/PNG/WebP/PDF).
 */
import type { Vendor } from '@/types';
import { deleteFile, hasRoomFor, putFile } from '@/lib/storage';
import { processUploadedFile, UploadRejected } from '@/lib/uploads/process';
import { UPLOAD_ERROR_MESSAGES } from '@/lib/uploads/limits';
import { updateVendor } from '@/lib/repository';

export const MAX_LOGO_BYTES = 2 * 1024 * 1024;

export function logoUrlFor(vendorId: string, fileId: string): string {
  return `/api/vendors/${encodeURIComponent(vendorId)}/logo?v=${encodeURIComponent(fileId)}`;
}

export type LogoResult = { ok: true; vendor: Vendor } | { ok: false; status: 400 | 413 | 503 | 404; error: string };

export async function storeVendorLogo(vendor: Vendor, file: FormDataEntryValue | null): Promise<LogoResult> {
  let processed;
  try {
    processed = await processUploadedFile(file);
  } catch (error) {
    if (error instanceof UploadRejected) return { ok: false, status: error.code === 'tooLarge' ? 413 : 400, error: UPLOAD_ERROR_MESSAGES[error.code] };
    return { ok: false, status: 400, error: UPLOAD_ERROR_MESSAGES.failed };
  }
  if (processed.mimeType === 'application/pdf') return { ok: false, status: 400, error: 'الشعار صورة فقط: JPEG أو PNG أو WebP' };
  if (processed.bytes.byteLength > MAX_LOGO_BYTES) return { ok: false, status: 413, error: 'حجم الشعار أكبر من 2 ميجابايت' };
  if (!hasRoomFor(processed.bytes.byteLength)) return { ok: false, status: 503, error: UPLOAD_ERROR_MESSAGES.storageFull };
  const fileId = await putFile(processed.bytes, processed.mimeType);
  const previous = vendor.logo_file_id;
  const updated = await updateVendor(vendor.id, { logo_file_id: fileId, logo_url: logoUrlFor(vendor.id, fileId) });
  if (!updated) {
    await deleteFile(fileId);
    return { ok: false, status: 404, error: 'الشركة غير موجودة' };
  }
  await deleteFile(previous);
  return { ok: true, vendor: updated };
}

export async function removeVendorLogo(vendor: Vendor): Promise<LogoResult> {
  const updated = await updateVendor(vendor.id, { logo_file_id: null, logo_url: null });
  if (!updated) return { ok: false, status: 404, error: 'الشركة غير موجودة' };
  await deleteFile(vendor.logo_file_id);
  return { ok: true, vendor: updated };
}
