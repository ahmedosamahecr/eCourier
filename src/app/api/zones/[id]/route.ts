import { NextRequest, NextResponse } from 'next/server';
import { getZoneById, removeZone } from '@/lib/repository';
import { notFound } from '@/lib/http/json';
import { requireStaff } from '@/lib/staff/session';

/** DELETE /api/zones/[id] (vendor.settings): removes the zone; its applicants keep their file without a zone. */
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireStaff(req, 'vendor.settings');
  if (!auth.ok) return auth.response;
  const zone = await getZoneById(params.id);
  if (!zone || zone.vendor_id !== auth.session.vendor.id) return notFound('المنطقة غير موجودة');
  await removeZone(zone.id);
  return NextResponse.json({ ok: true });
}
