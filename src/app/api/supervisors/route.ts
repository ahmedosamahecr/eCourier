import { NextRequest, NextResponse } from 'next/server';
import { addSupervisor } from '@/lib/repository';
import { normalizeEgyptianMobile } from '@/lib/egypt/mobile';

export async function POST(req: NextRequest) {
  let body: { vendorId?: string; name?: string; phone?: string; email?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'طلب غير صالح' }, { status: 400 });
  }
  const name = (body.name ?? '').trim().replace(/\s+/g, ' ');
  const phone = normalizeEgyptianMobile(body.phone ?? '');
  if (!body.vendorId || name.length < 3) return NextResponse.json({ error: 'اكتب اسم المشرف' }, { status: 400 });
  if (!phone) return NextResponse.json({ error: 'رقم موبايل مصري غير صحيح' }, { status: 400 });

  const supervisor = await addSupervisor(body.vendorId, name, phone, body.email);
  return NextResponse.json(supervisor, { status: 201 });
}
