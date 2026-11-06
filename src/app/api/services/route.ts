import { NextRequest, NextResponse } from 'next/server';
import { createService, getServicesByVendor, getSubscriptionsByVendor, getVendorById } from '@/lib/repository';
import { readServiceInput } from '@/lib/payroll/rules';
import { badRequest, fieldError, notFound, readJson } from '@/lib/http/json';

/** GET /api/services?vendorId=… → { services, subscribers: { [serviceId]: activeCount } } */
export async function GET(req: NextRequest) {
  const vendorId = req.nextUrl.searchParams.get('vendorId');
  if (!vendorId) return badRequest('vendorId مطلوب');
  const [services, subscriptions] = await Promise.all([getServicesByVendor(vendorId), getSubscriptionsByVendor(vendorId)]);
  const subscribers: Record<string, number> = {};
  for (const subscription of subscriptions) {
    if (subscription.ended_week !== null) continue;
    subscribers[subscription.service_id] = (subscribers[subscription.service_id] ?? 0) + 1;
  }
  return NextResponse.json({ services, subscribers });
}

/** POST /api/services { vendorId, name, description, weekly_fee_piasters } */
export async function POST(req: NextRequest) {
  const body = await readJson(req);
  const vendorId = typeof body === 'object' && body !== null ? (body as { vendorId?: unknown }).vendorId : null;
  if (typeof vendorId !== 'string' || !(await getVendorById(vendorId))) return notFound('الشركة غير موجودة');
  const read = readServiceInput(body);
  if (!read.ok) return fieldError(read.error);
  const existing = await getServicesByVendor(vendorId);
  if (existing.some((s) => s.name === read.value.name)) return fieldError({ field: 'name', message: 'توجد خدمة بهذا الاسم بالفعل' });
  const service = await createService(vendorId, read.value);
  return NextResponse.json(service, { status: 201 });
}
