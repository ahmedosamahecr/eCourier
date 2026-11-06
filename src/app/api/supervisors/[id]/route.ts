import { NextRequest, NextResponse } from 'next/server';
import { removeSupervisor } from '@/lib/repository';

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  await removeSupervisor(params.id);
  return NextResponse.json({ success: true });
}
