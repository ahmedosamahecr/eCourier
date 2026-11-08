import { NextResponse } from 'next/server';
import { readSiteMedia } from '@/lib/site/media';

/**
 * GET /api/site/media/[id]: a website image, public (marketing images are meant to be seen). Ids
 * are random and never reused, so the answer is cached for good.
 */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const media = await readSiteMedia(params.id);
  if (!media) return new NextResponse('Not found', { status: 404 });
  return new NextResponse(new Uint8Array(media.bytes), {
    headers: {
      'Content-Type': media.mimeType,
      'Content-Length': String(media.bytes.byteLength),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline',
    },
  });
}
