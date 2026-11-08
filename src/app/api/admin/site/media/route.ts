import { NextRequest, NextResponse } from 'next/server';
import { BodyTooLarge, readMultipartForm } from '@/lib/http/request-guards';
import { requireAdmin } from '@/lib/platform/session';
import { SITE_MEDIA_MAX_BYTES, storeSiteMedia } from '@/lib/site/media';
import { siteRefused } from '@/lib/site/http';

/** POST multipart { file } (site.manage) → { id, url }. JPEG, PNG or WebP up to 5 MB, metadata stripped. */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, 'site.manage');
  if (!auth.ok) return auth.response;
  let form: FormData;
  try {
    form = await readMultipartForm(req, SITE_MEDIA_MAX_BYTES + 64 * 1024);
  } catch (error) {
    if (error instanceof BodyTooLarge) return siteRefused({ status: 413, error: 'حجم الصورة أكبر من 5 ميجابايت' });
    return siteRefused({ status: 400, error: 'طلب غير صالح' });
  }
  const stored = await storeSiteMedia(form.get('file'));
  if (!stored.ok) return siteRefused(stored);
  return NextResponse.json({ id: stored.id, url: stored.url }, { status: 201 });
}
