import { NextRequest } from 'next/server';
import { getVendorById } from '@/lib/repository';
import { getFile } from '@/lib/storage';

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
