import { NextRequest, NextResponse } from 'next/server';
import { createService, getServicesByVendor, getSubscriptionsByVendor } from '@/lib/repository';
import { readServiceInput } from '@/lib/payroll/rules';
import { fieldError, readJson } from '@/lib/http/json';
import { requireStaff } from '@/lib/staff/session';

/** GET /api/services (dashboard.view) → { services, subscribers: { [serviceId]: activeCount } } for the member's company. */
export async function GET(req: NextRequest) {
  const auth = await requireStaff(req, 'dashboard.view', { entitlements: ['optional_services'] });
  if (!auth.ok) return auth.response;
  const vendorId = auth.session.vendor.id;
  const [services, subscriptions] = await Promise.all([getServicesByVendor(vendorId), getSubscriptionsByVendor(vendorId)]);
  const subscribers: Record<string, number> = {};
  for (const subscription of subscriptions) {
    if (subscription.ended_week !== null) continue;
    subscribers[subscription.service_id] = (subscribers[subscription.service_id] ?? 0) + 1;
  }
  return NextResponse.json({ services, subscribers });
}

/** POST /api/services { name, description, weekly_fee_piasters } (services.manage). Any vendorId in the body is ignored. */
export async function POST(req: NextRequest) {
  const auth = await requireStaff(req, 'services.manage', { entitlements: ['optional_services'] });
  if (!auth.ok) return auth.response;
  const vendorId = auth.session.vendor.id;
  const read = readServiceInput(await readJson(req));
  if (!read.ok) return fieldError(read.error);
  const existing = await getServicesByVendor(vendorId);
  if (existing.some((s) => s.name === read.value.name)) return fieldError({ field: 'name', message: 'توجد خدمة بهذا الاسم بالفعل' });
  const service = await createService(vendorId, read.value);
  return NextResponse.json(service, { status: 201 });
}
