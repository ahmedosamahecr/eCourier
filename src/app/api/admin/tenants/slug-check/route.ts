import { NextRequest, NextResponse } from 'next/server';
import { isSlugTaken } from '@/lib/repository';
import { requireAdmin } from '@/lib/platform/session';
import { normalizeSlug, slugProblem } from '@/lib/platform/rules';

/** GET /api/admin/tenants/slug-check?slug=&except= (tenants.manage) → { available, problem }. */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'tenants.manage');
  if (!auth.ok) return auth.response;
  const slug = normalizeSlug(req.nextUrl.searchParams.get('slug') ?? '');
  const problem = slugProblem(slug);
  if (problem) return NextResponse.json({ available: false, problem });
  const taken = await isSlugTaken(slug, req.nextUrl.searchParams.get('except') ?? undefined);
  return NextResponse.json({ available: !taken, problem: taken ? 'هذا الرابط مستخدم لشركة أخرى' : null });
}
