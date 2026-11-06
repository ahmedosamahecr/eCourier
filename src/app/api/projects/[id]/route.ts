import { NextRequest, NextResponse } from 'next/server';
import { getProjectById, getProjectsByVendor, updateProject } from '@/lib/repository';
import { readPayTerms, readProjectInput } from '@/lib/payroll/rules';
import { badRequest, fieldError, notFound, readJson } from '@/lib/http/json';

/**
 * PATCH /api/projects/[id]
 *  { name, client_name, default_terms }  → edit
 *  { is_active: false }                  → archive (hidden from new assignments, kept on history)
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const project = await getProjectById(params.id);
  if (!project) return notFound('المشروع غير موجود');
  const body = await readJson(req);
  if (typeof body !== 'object' || body === null) return badRequest('طلب غير صالح');
  const record = body as Record<string, unknown>;

  if (typeof record.is_active === 'boolean' && Object.keys(record).length === 1) {
    return NextResponse.json(await updateProject(project.id, { is_active: record.is_active }));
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
