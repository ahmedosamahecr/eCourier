import { NextRequest, NextResponse } from 'next/server';
import { isSameOriginRequest } from '@/lib/http/request-guards';
import { badRequest, fieldError, notFound, readJson } from '@/lib/http/json';
import { readWeekStart } from '@/lib/payroll/rules';
import { requireStaff } from '@/lib/staff/session';
import { getProjectById } from '@/lib/repository';
import { closeProjectWeek, readLatestClose } from '@/lib/close/service';

/**
 * GET /api/weeks/[weekStart]/close?project_id=… (payroll.read)
 * → the newest stored close of that week, or 404 when the week has not been closed yet.
 */
export async function GET(req: NextRequest, { params }: { params: { weekStart: string } }) {
  const auth = await requireStaff(req, 'payroll.read', { entitlements: ['payroll'] });
  if (!auth.ok) return auth.response;
  const week = readWeekStart(params.weekStart);
  if (!week.ok) return fieldError(week.error);
  const project = await projectOf(req, auth.session.vendor.id);
  if (!project.ok) return project.response;
  const latest = await readLatestClose(auth.session.vendor.id, project.value, week.value);
  if (!latest) return notFound('لم يُغلق هذا الأسبوع بعد');
  return NextResponse.json(
    { week: latest.week, run: latest.run, lines: latest.lines },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

/**
 * POST /api/weeks/[weekStart]/close { project_id } (payroll.write)
 * → closes the week and stores it as the next version. Closing a closed week writes a new version;
 * the previous one is kept and linked through supersedes_id.
 */
export async function POST(req: NextRequest, { params }: { params: { weekStart: string } }) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: 'طلب غير مسموح' }, { status: 403 });
  const auth = await requireStaff(req, 'payroll.write', { entitlements: ['payroll'] });
  if (!auth.ok) return auth.response;
  const week = readWeekStart(params.weekStart);
  if (!week.ok) return fieldError(week.error);
  const body = (await readJson(req)) as { project_id?: unknown } | null;
  if (typeof body?.project_id !== 'string' || !body.project_id) return badRequest('المشروع مطلوب', { field: 'project_id' });
  const project = await getProjectById(body.project_id);
  if (!project || project.vendor_id !== auth.session.vendor.id) return notFound('المشروع غير موجود');
  const closed = await closeProjectWeek(auth.session.vendor.id, project.id, week.value);
  return NextResponse.json(
    { week_start: week.value, project_id: project.id, run: closed.run, lines: closed.lines, totals: closed.result.totals, issues: closed.result.issues },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

type ProjectResolution = { ok: true; value: string } | { ok: false; response: NextResponse };

/** The project comes from the query string and must belong to the signed-in company. */
async function projectOf(req: NextRequest, vendorId: string): Promise<ProjectResolution> {
  const projectId = req.nextUrl.searchParams.get('project_id') ?? '';
  if (!projectId) return { ok: false, response: badRequest('المشروع مطلوب', { field: 'project_id' }) };
  const project = await getProjectById(projectId);
  if (!project || project.vendor_id !== vendorId) return { ok: false, response: notFound('المشروع غير موجود') };
  return { ok: true, value: project.id };
}
