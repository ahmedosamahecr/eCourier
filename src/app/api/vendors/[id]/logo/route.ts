import { NextRequest, NextResponse } from 'next/server';
import { getVendorById } from '@/lib/repository';
import { getFile } from '@/lib/storage';
import { BodyTooLarge, readMultipartForm } from '@/lib/http/request-guards';
import { requireStaff } from '@/lib/staff/session';
import { MAX_LOGO_BYTES, removeVendorLogo, storeVendorLogo } from '@/lib/branding/logo';

export const dynamic = 'force-dynamic';

/**
 * GET /api/vendors/[id]/logo — public: the logo already appears on the tenant's public page. Each
 * upload gets a new URL (?v=<fileId>), so the response may be cached forever. Fixed content type and
 * nosniff; only JPEG/PNG/WebP are ever stored as logos (src/lib/branding/logo.ts).
 */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const vendor = await getVendorById(params.id);
  const file = vendor?.logo_file_id ? await getFile(vendor.logo_file_id) : null;
  if (!file || !file.mimeType.startsWith('image/')) {
    return new Response('Not found.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' } });
  }
  return new Response(file.bytes, {
    status: 200,
    headers: {
      'Content-Type': file.mimeType,
      'Content-Length': String(file.bytes.byteLength),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
    },
  });
}

/** Dashboard owner/team upload. The public GET above never grants write access. */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireStaff(req, 'vendor.settings', { entitlements: ['custom_branding'] });
  if (!auth.ok) return auth.response;
  if (auth.session.vendor.id !== params.id) return new NextResponse(null, { status: 404 });
  let form: FormData;
  try {
    form = await readMultipartForm(req, MAX_LOGO_BYTES + 64 * 1024);
  } catch (error) {
    if (error instanceof BodyTooLarge) return NextResponse.json({ error: 'حجم الشعار أكبر من 2 ميجابايت' }, { status: 413 });
    return NextResponse.json({ error: 'طلب غير صالح' }, { status: 400 });
  }
  const outcome = await storeVendorLogo(auth.session.vendor, form.get('file'));
  return outcome.ok ? NextResponse.json({ vendor: outcome.vendor }, { status: 201 }) : NextResponse.json({ error: outcome.error }, { status: outcome.status });
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireStaff(req, 'vendor.settings', { entitlements: ['custom_branding'] });
  if (!auth.ok) return auth.response;
  if (auth.session.vendor.id !== params.id) return new NextResponse(null, { status: 404 });
  const outcome = await removeVendorLogo(auth.session.vendor);
  return outcome.ok ? NextResponse.json({ vendor: outcome.vendor }) : NextResponse.json({ error: outcome.error }, { status: outcome.status });
}
