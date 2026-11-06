import { NextRequest, NextResponse } from 'next/server';
import { createProject, getBranchesByVendor, getProjectsByVendor, getVendorById } from '@/lib/repository';
import { readProjectInput } from '@/lib/payroll/rules';
import { badRequest, fieldError, notFound, readJson } from '@/lib/http/json';

/** GET /api/projects?vendorId=… → { projects, branches } */
export async function GET(req: NextRequest) {
  const vendorId = req.nextUrl.searchParams.get('vendorId');
  if (!vendorId) return badRequest('vendorId مطلوب');
  const [projects, branches] = await Promise.all([getProjectsByVendor(vendorId), getBranchesByVendor(vendorId)]);
  return NextResponse.json({ projects, branches });
}

/** POST /api/projects { vendorId, name, client_name, default_terms } */
export async function POST(req: NextRequest) {
  const body = await readJson(req);
  const vendorId = typeof body === 'object' && body !== null ? (body as { vendorId?: unknown }).vendorId : null;
  if (typeof vendorId !== 'string' || !(await getVendorById(vendorId))) return notFound('الشركة غير موجودة');
  const read = readProjectInput(body);
  if (!read.ok) return fieldError(read.error);
  const existing = await getProjectsByVendor(vendorId);
  if (existing.some((p) => p.name.toLowerCase() === read.value.name.toLowerCase())) {
    return fieldError({ field: 'name', message: 'يوجد مشروع بهذا الاسم بالفعل' });
  }
  const project = await createProject(vendorId, read.value);
  return NextResponse.json(project, { status: 201 });
}
