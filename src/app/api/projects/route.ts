import { NextRequest, NextResponse } from 'next/server';
import { createProject, getBranchesByVendor, getProjectsByVendor, withRepositoryWrite } from '@/lib/repository';
import { readProjectInput } from '@/lib/payroll/rules';
import { fieldError, readJson } from '@/lib/http/json';
import { requireStaff } from '@/lib/staff/session';
import { getTenantEntitlements, planLimitResponse } from '@/lib/platform/entitlements-server';

/** GET /api/projects (dashboard.view) → { projects, branches } of the signed-in member's company. */
export async function GET(req: NextRequest) {
  const auth = await requireStaff(req, 'dashboard.view');
  if (!auth.ok) return auth.response;
  const vendorId = auth.session.vendor.id;
  const [projects, branches] = await Promise.all([getProjectsByVendor(vendorId), getBranchesByVendor(vendorId)]);
  return NextResponse.json({ projects, branches });
}

/** POST /api/projects { name, client_name, default_terms } (vendor.settings). Any vendorId in the body is ignored. */
export async function POST(req: NextRequest) {
  const auth = await requireStaff(req, 'vendor.settings');
  if (!auth.ok) return auth.response;
  const vendorId = auth.session.vendor.id;
  const read = readProjectInput(await readJson(req));
  if (!read.ok) return fieldError(read.error);
  return withRepositoryWrite(async () => {
    const existing = await getProjectsByVendor(vendorId);
    const entitlements = await getTenantEntitlements(vendorId);
    if (!entitlements.allows('max_active_projects', existing.filter((project) => project.is_active).length)) return planLimitResponse('max_active_projects');
    if (existing.some((p) => p.name.toLowerCase() === read.value.name.toLowerCase())) {
      return fieldError({ field: 'name', message: 'يوجد مشروع بهذا الاسم بالفعل' });
    }
    const project = await createProject(vendorId, read.value);
    return NextResponse.json(project, { status: 201 });
  });
}
