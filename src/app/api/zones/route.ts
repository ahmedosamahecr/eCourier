import { NextRequest, NextResponse } from 'next/server';
import { addZone } from '@/lib/repository';

export async function POST(req: NextRequest) {
  const { vendorId, zoneName } = await req.json();
  const zone = await addZone(vendorId, zoneName);
  return NextResponse.json(zone);
}
