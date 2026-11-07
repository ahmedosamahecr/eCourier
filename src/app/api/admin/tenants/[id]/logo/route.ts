import { NextRequest, NextResponse } from 'next/server';
import { BodyTooLarge, readMultipartForm } from '@/lib/http/request-guards';
import { requireAdminTenant } from '@/lib/platform/session';
import { operatorActor } from '@/lib/platform/service';
import { recordLogoChange } from '@/lib/platform/tenants';
import { MAX_LOGO_BYTES, removeVendorLogo, storeVendorLogo } from '@/lib/branding/logo';
import { refused } from '@/lib/platform/http';

/** POST (multipart: file, reason?) — upload or replace the tenant's logo (tenants.manage). */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdminTenant(req, 'tenants.manage', params.id);
  if (!auth.ok) return auth.response;
  let form: FormData;
  try {
    form = await readMultipartForm(req, MAX_LOGO_BYTES + 64 * 1024);
  } catch (error) {
    if (error instanceof BodyTooLarge) return NextResponse.json({ error: 'حجم الشعار أكبر من 2 ميجابايت' }, { status: 413 });
    return NextResponse.json({ error: 'طلب غير صالح' }, { status: 400 });
  }
  const outcome = await storeVendorLogo(auth.vendor, form.get('file'));
  if (!outcome.ok) return refused(outcome);
  const reason = form.get('reason');
  await recordLogoChange(operatorActor(auth.session.admin), auth.vendor, outcome.vendor, typeof reason === 'string' && reason.trim() ? reason.trim().slice(0, 300) : null);
  return NextResponse.json({ vendor: outcome.vendor }, { status: 201 });
}

/** DELETE — remove the tenant's logo (tenants.manage). */
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdminTenant(req, 'tenants.manage', params.id);
  if (!auth.ok) return auth.response;
  const outcome = await removeVendorLogo(auth.vendor);
  if (!outcome.ok) return refused(outcome);
  await recordLogoChange(operatorActor(auth.session.admin), auth.vendor, outcome.vendor, null);
  return NextResponse.json({ vendor: outcome.vendor });
}
