import { NextRequest, NextResponse } from 'next/server';
import { addZone, getZonesByVendor, withRepositoryWrite } from '@/lib/repository';
import { badRequest, fieldError, readJson } from '@/lib/http/json';
import { requireStaff } from '@/lib/staff/session';
import { getTenantEntitlements, planLimitResponse } from '@/lib/platform/entitlements-server';

const ZONE_NAME_MAX = 60;

/** POST /api/zones { zoneName } (vendor.settings) → a new service zone for the signed-in member's company. */
export async function POST(req: NextRequest) {
  const auth = await requireStaff(req, 'vendor.settings');
  if (!auth.ok) return auth.response;
  const body = (await readJson(req)) as { zoneName?: unknown } | null;
  const zoneName = typeof body?.zoneName === 'string' ? body.zoneName.trim().replace(/\s+/g, ' ') : '';
  if (zoneName.length < 2) return badRequest('اكتب اسم المنطقة', { field: 'zoneName' });
  if (zoneName.length > ZONE_NAME_MAX) return badRequest('اسم المنطقة أطول من المسموح', { field: 'zoneName' });
  return withRepositoryWrite(async () => {
    const existing = await getZonesByVendor(auth.session.vendor.id);
    const entitlements = await getTenantEntitlements(auth.session.vendor.id);
    if (!entitlements.allows('max_service_zones', existing.length)) return planLimitResponse('max_service_zones');
    if (existing.some((z) => z.zone_name === zoneName)) return fieldError({ field: 'zoneName', message: 'توجد منطقة بهذا الاسم بالفعل' });
    const zone = await addZone(auth.session.vendor.id, zoneName);
    return NextResponse.json(zone, { status: 201 });
  });
}
