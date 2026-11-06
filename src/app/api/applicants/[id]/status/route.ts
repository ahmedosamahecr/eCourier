import { NextRequest, NextResponse } from 'next/server';
import { updateApplicantStatus, withoutCredentials } from '@/lib/repository';
import { PIPELINE_ORDER } from '@/lib/constants';
import type { ApplicantStatus } from '@/types';

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  let status: ApplicantStatus | undefined;
  try {
    ({ status } = (await req.json()) as { status?: ApplicantStatus });
  } catch {
    return NextResponse.json({ error: 'طلب غير صالح' }, { status: 400 });
  }
  if (!status || !PIPELINE_ORDER.includes(status)) {
    return NextResponse.json({ error: 'مرحلة غير معروفة' }, { status: 400 });
  }

  const updated = await updateApplicantStatus(params.id, status);
  if (!updated) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(withoutCredentials(updated));
}
