import { NextRequest } from 'next/server';
import { getFile } from '@/lib/storage';
import { verifyFileSignature } from '@/lib/security/signing';

export const dynamic = 'force-dynamic';

/**
 * GET /api/files/[fileId]?exp=...&sig=... serves one private document file. Only links signed by the
 * server work, and only until they expire (15 minutes for the team, 2 hours in the tracking portal).
 * Never cached, fixed content type, no sniffing; same headers as the Couriers System download route.
 */

const BASE_HEADERS = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
} as const;

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

function refuse(status: 403 | 404, message: string) {
  return new Response(message, { status, headers: { ...BASE_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' } });
}

export async function GET(req: NextRequest, { params }: { params: { fileId: string } }) {
  const { searchParams } = new URL(req.url);
  if (!verifyFileSignature(params.fileId, searchParams.get('exp'), searchParams.get('sig'))) {
    return refuse(403, 'This link has expired or is not valid. Reopen the document to get a new one.');
  }
  const file = await getFile(params.fileId);
  if (!file) return refuse(404, 'Not found.');

  const extension = EXTENSIONS[file.mimeType] ?? 'bin';
  return new Response(file.bytes, {
    status: 200,
    headers: {
      ...BASE_HEADERS,
      'Content-Type': file.mimeType,
      'Content-Length': String(file.bytes.byteLength),
      // Images are previewed in place; a PDF is downloaded, never rendered inline.
      'Content-Disposition': `${extension === 'pdf' ? 'attachment' : 'inline'}; filename="document.${extension}"`,
      'Content-Security-Policy': "frame-ancestors 'self'",
    },
  });
}
