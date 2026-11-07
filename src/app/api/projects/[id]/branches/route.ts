import { NextRequest, NextResponse } from 'next/server';
import { createBranch, getBranchesByVendor, getProjectById, getZonesByVendor } from '@/lib/repository';
import { readBranchInput } from '@/lib/payroll/rules';
import { fieldError, notFound, readJson } from '@/lib/http/json';
import { requireStaff } from '@/lib/staff/session';

/** POST /api/projects/[id]/branches { name, zone_id, terms_override } (vendor.settings) */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireStaff(req, 'vendor.settings');
  if (!auth.ok) return auth.response;
  const project = await getProjectById(params.id);
  if (!project || project.vendor_id !== auth.session.vendor.id) return notFound('المشروع غير موجود');
  const read = readBranchInput(await readJson(req));
  if (!read.ok) return fieldError(read.error);
  if (read.value.zone_id) {
    const zones = await getZonesByVendor(project.vendor_id);
    if (!zones.some((z) => z.id === read.value.zone_id)) return fieldError({ field: 'zone_id', message: 'المنطقة غير موجودة' });
  }
  const branches = (await getBranchesByVendor(project.vendor_id)).filter((b) => b.project_id === project.id);
  if (branches.some((b) => b.name.toLowerCase() === read.value.name.toLowerCase())) {
    return fieldError({ field: 'name', message: 'يوجد فرع بهذا الاسم في المشروع' });
  }
  const branch = await createBranch(project.id, read.value);
  return NextResponse.json(branch, { status: 201 });
}
