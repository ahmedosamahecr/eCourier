import { NextRequest, NextResponse } from 'next/server';
import { updateVendor } from '@/lib/repository';

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const body = await req.json();
  const updated = await updateVendor(params.id, body);
  if (!updated) {
    return NextResponse.json({ error: 'Vendor not found' }, { status: 404 });
  }
  return NextResponse.json(updated);
}
