import { NextRequest, NextResponse } from 'next/server';
import { assignSupervisor, withoutCredentials } from '@/lib/repository';

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  let supervisorId: string | null = null;
  try {
    ({ supervisorId } = (await req.json()) as { supervisorId: string | null });
  } catch {
    return NextResponse.json({ error: 'طلب غير صالح' }, { status: 400 });
  }
  const updated = await assignSupervisor(params.id, supervisorId || null);
  if (!updated) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(withoutCredentials(updated));
}
