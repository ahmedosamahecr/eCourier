import { NextRequest, NextResponse } from 'next/server';
import { removeZone } from '@/lib/repository';

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  await removeZone(params.id);
  return NextResponse.json({ success: true });
}
