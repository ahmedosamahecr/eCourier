import { NextRequest, NextResponse } from 'next/server';
import { getBranchById, getBranchesByVendor, getProjectById, getZonesByVendor, updateBranch } from '@/lib/repository';
import { readBranchInput } from '@/lib/payroll/rules';
import { badRequest, fieldError, notFound, readJson } from '@/lib/http/json';
import { requireStaff } from '@/lib/staff/session';

/**
 * PATCH /api/branches/[id] (vendor.settings)
 *  { name, zone_id, terms_override }  → edit (terms_override null = follow the project)
 *  { is_active: false }               → archive
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireStaff(req, 'vendor.settings');
  if (!auth.ok) return auth.response;
  const branch = await getBranchById(params.id);
  if (!branch) return notFound('الفرع غير موجود');
  const project = await getProjectById(branch.project_id);
  // A branch belongs to the company through its project; other companies' branches do not exist here.
  if (!project || project.vendor_id !== auth.session.vendor.id) return notFound('الفرع غير موجود');
  const body = await readJson(req);
  if (typeof body !== 'object' || body === null) return badRequest('طلب غير صالح');
  const record = body as Record<string, unknown>;

  if (typeof record.is_active === 'boolean' && Object.keys(record).length === 1) {
    return NextResponse.json(await updateBranch(branch.id, { is_active: record.is_active }));
  }

  const read = readBranchInput({
    name: record.name ?? branch.name,
    zone_id: record.zone_id === undefined ? branch.zone_id : record.zone_id,
    terms_override: record.terms_override === undefined ? branch.terms_override : record.terms_override,
  });
  if (!read.ok) return fieldError(read.error);
  if (read.value.zone_id) {
    const zones = await getZonesByVendor(project.vendor_id);
    if (!zones.some((z) => z.id === read.value.zone_id)) return fieldError({ field: 'zone_id', message: 'المنطقة غير موجودة' });
  }
  const siblings = (await getBranchesByVendor(project.vendor_id)).filter((b) => b.project_id === project.id && b.id !== branch.id);
  if (siblings.some((b) => b.name.toLowerCase() === read.value.name.toLowerCase())) {
    return fieldError({ field: 'name', message: 'يوجد فرع بهذا الاسم في المشروع' });
  }
  return NextResponse.json(await updateBranch(branch.id, read.value));
}
