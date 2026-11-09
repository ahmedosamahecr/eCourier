import { NextRequest, NextResponse } from 'next/server';
import { getProjectById, getProjectsByVendor, updateProject, withRepositoryWrite } from '@/lib/repository';
import { readPayTerms, readProjectInput } from '@/lib/payroll/rules';
import { badRequest, fieldError, notFound, readJson } from '@/lib/http/json';
import { requireStaff } from '@/lib/staff/session';
import { getTenantEntitlements, planLimitResponse } from '@/lib/platform/entitlements-server';

/**
 * PATCH /api/projects/[id] (vendor.settings)
 *  { name, client_name, default_terms }  → edit
 *  { is_active: false }                  → archive (hidden from new assignments, kept on history)
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireStaff(req, 'vendor.settings');
  if (!auth.ok) return auth.response;
  const project = await getProjectById(params.id);
  if (!project || project.vendor_id !== auth.session.vendor.id) return notFound('المشروع غير موجود');
  const body = await readJson(req);
  if (typeof body !== 'object' || body === null) return badRequest('طلب غير صالح');
  const record = body as Record<string, unknown>;

  if (typeof record.is_active === 'boolean' && Object.keys(record).length === 1) {
    return withRepositoryWrite(async () => {
      const current = await getProjectById(project.id);
      if (!current || current.vendor_id !== auth.session.vendor.id) return notFound('المشروع غير موجود');
      if (record.is_active && !current.is_active) {
        const projects = await getProjectsByVendor(current.vendor_id);
        const entitlements = await getTenantEntitlements(current.vendor_id);
        if (!entitlements.allows('max_active_projects', projects.filter((item) => item.is_active).length)) return planLimitResponse('max_active_projects');
      }
      return NextResponse.json(await updateProject(current.id, { is_active: record.is_active as boolean }));
    });
  }

  // Partial edits: merge with the current values before validating as a whole.
  const read = readProjectInput({
    name: record.name ?? project.name,
    client_name: record.client_name ?? project.client_name,
    default_terms: record.default_terms ?? project.default_terms,
  });
  if (!read.ok) return fieldError(read.error);
  if (record.default_terms !== undefined) {
    const terms = readPayTerms(record.default_terms, 'default_terms');
    if (!terms.ok) return fieldError(terms.error);
  }
  const siblings = await getProjectsByVendor(project.vendor_id);
  if (siblings.some((p) => p.id !== project.id && p.name.toLowerCase() === read.value.name.toLowerCase())) {
    return fieldError({ field: 'name', message: 'يوجد مشروع بهذا الاسم بالفعل' });
  }
  return NextResponse.json(await updateProject(project.id, read.value));
}
