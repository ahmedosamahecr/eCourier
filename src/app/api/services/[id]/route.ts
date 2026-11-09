import { NextRequest, NextResponse } from 'next/server';
import { getServiceById, getServicesByVendor, updateService } from '@/lib/repository';
import { readServiceInput } from '@/lib/payroll/rules';
import { badRequest, fieldError, notFound, readJson } from '@/lib/http/json';
import { requireStaff } from '@/lib/staff/session';

/**
 * PATCH /api/services/[id] (services.manage)
 *  { name, description, weekly_fee_piasters } → edit (a new fee applies from the next calculation)
 *  { is_active: false }                       → stop offering it (existing subscriptions keep charging)
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireStaff(req, 'services.manage', { entitlements: ['optional_services'] });
  if (!auth.ok) return auth.response;
  const service = await getServiceById(params.id);
  if (!service || service.vendor_id !== auth.session.vendor.id) return notFound('الخدمة غير موجودة');
  const body = await readJson(req);
  if (typeof body !== 'object' || body === null) return badRequest('طلب غير صالح');
  const record = body as Record<string, unknown>;

  if (typeof record.is_active === 'boolean' && Object.keys(record).length === 1) {
    return NextResponse.json(await updateService(service.id, { is_active: record.is_active }));
  }

  const read = readServiceInput({
    name: record.name ?? service.name,
    description: record.description ?? service.description,
    weekly_fee_piasters: record.weekly_fee_piasters ?? service.weekly_fee_piasters,
  });
  if (!read.ok) return fieldError(read.error);
  const siblings = (await getServicesByVendor(service.vendor_id)).filter((s) => s.id !== service.id);
  if (siblings.some((s) => s.name === read.value.name)) return fieldError({ field: 'name', message: 'توجد خدمة بهذا الاسم بالفعل' });
  return NextResponse.json(await updateService(service.id, read.value));
}
