/**
 * Website images (design.md D7): uploads go through the shared pipeline (magic-byte sniffing,
 * metadata stripping); JPEG, PNG and WebP only, so no SVG scripts. Files live in
 * .data/site/media/<id>.<ext> and are public through GET /api/site/media/[id]. Server only.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { processUploadedFile, UploadRejected } from '@/lib/uploads/process';
import { UPLOAD_ERROR_MESSAGES } from '@/lib/uploads/limits';
import { MEDIA_ID_PATTERN } from './validate';
import { SITE_MEDIA_DIR } from './store';
import { getSupabaseServerClient, usesSupabaseDataSource } from '../supabaseServer.ts';

export const SITE_MEDIA_MAX_BYTES = 5 * 1024 * 1024;

const EXTENSIONS = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' } as const;
type ImageType = keyof typeof EXTENSIONS;

export function siteMediaUrl(id: string): string {
  return `/api/site/media/${id}`;
}

export type MediaResult = { ok: true; id: string; url: string; mime_type: ImageType; bytes: number } | { ok: false; status: 400 | 413; error: string };

export async function storeSiteMedia(file: FormDataEntryValue | null): Promise<MediaResult> {
  let processed;
  try {
    processed = await processUploadedFile(file);
  } catch (error) {
    if (error instanceof UploadRejected) return { ok: false, status: error.code === 'tooLarge' ? 413 : 400, error: UPLOAD_ERROR_MESSAGES[error.code] };
    return { ok: false, status: 400, error: UPLOAD_ERROR_MESSAGES.failed };
  }
  if (!(processed.mimeType in EXTENSIONS)) return { ok: false, status: 400, error: 'الصورة JPEG أو PNG أو WebP فقط' };
  if (processed.bytes.byteLength > SITE_MEDIA_MAX_BYTES) return { ok: false, status: 413, error: 'حجم الصورة أكبر من 5 ميجابايت' };
  const type = processed.mimeType as ImageType;
  const id = `m-${randomBytes(8).toString('hex')}`;
  if (usesSupabaseDataSource()) {
    const stored = await getSupabaseServerClient()
      .storage.from('site-media')
      .upload(`${id}.${EXTENSIONS[type]}`, processed.bytes, { contentType: type, cacheControl: '31536000', upsert: false });
    if (stored.error) return { ok: false, status: 400, error: UPLOAD_ERROR_MESSAGES.failed };
  } else {
    await fs.mkdir(SITE_MEDIA_DIR, { recursive: true });
    await fs.writeFile(path.join(SITE_MEDIA_DIR, `${id}.${EXTENSIONS[type]}`), processed.bytes);
  }
  return { ok: true, id, url: siteMediaUrl(id), mime_type: type, bytes: processed.bytes.byteLength };
}

/** The image for a valid id, or null. The id pattern keeps the lookup inside the media folder. */
export async function readSiteMedia(id: string): Promise<{ bytes: Buffer; mimeType: ImageType } | null> {
  if (!MEDIA_ID_PATTERN.test(id)) return null;
  for (const [mimeType, extension] of Object.entries(EXTENSIONS) as [ImageType, string][]) {
    if (usesSupabaseDataSource()) {
      const downloaded = await getSupabaseServerClient().storage.from('site-media').download(`${id}.${extension}`);
      if (!downloaded.error && downloaded.data) return { bytes: Buffer.from(await downloaded.data.arrayBuffer()), mimeType };
      continue;
    }
    try {
      return { bytes: await fs.readFile(path.join(SITE_MEDIA_DIR, `${id}.${extension}`)), mimeType };
    } catch {
      // Try the next extension.
    }
  }
  return null;
}
