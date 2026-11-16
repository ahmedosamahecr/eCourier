import { NextRequest, NextResponse } from 'next/server';
import { getApplicantByCode, getNotesByApplicant, getSupervisorsByVendor, getVendorById } from '@/lib/repository';
import { normalizeEgyptianMobile } from '@/lib/egypt/mobile';
import { toWesternDigits } from '@/lib/egypt/digits';
import { documentViewsOf } from '@/lib/documents-server';
import { APPLICANT_FILE_LINK_TTL_SECONDS, createApplicantToken } from '@/lib/security/signing';
import { createFailureLimiter } from '@/lib/security/rate-limit';
import { verifyPassword } from '@/lib/security/password';
import { TENANT_INACTIVE_ERROR, tenantCanOperate } from '@/lib/platform/tenant-access';
import { clientIp, isSameOriginRequest } from '@/lib/http/request-guards';
import { readJson } from '@/lib/http/json';
import type { TrackedApplicant } from '@/types';

/** 8 wrong tries per application code, or 30 per IP, within 15 minutes. */
const perCode = createFailureLimiter('track-code', 8, 15 * 60 * 1000);
const perIp = createFailureLimiter('track-ip', 30, 15 * 60 * 1000);

/** "amz-1004", "#AMZ-1004", "AMZ 1004" or Arabic-Indic digits → "#AMZ-1004". */
function normalizeCode(raw: string): string {
  const compact = toWesternDigits(raw).toUpperCase().replace(/[\s#-]/g, '');
  const match = /^([A-Z]+)(\d+)$/.exec(compact);
  return match ? `#${match[1]}-${match[2]}` : `#${compact}`;
}

/**
 * Applicant self-service login. Requires the three facts only the applicant knows (code, phone,
 * password), never returns credentials or identity data, and issues a 2-hour signed token that
 * authorizes document uploads from the tracking portal.
 */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: 'طلب غير مسموح' }, { status: 403 });
  const body = (await readJson(req, 8 * 1024)) as { code?: unknown; phone?: unknown; password?: unknown } | null;
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'طلب غير صالح' }, { status: 400 });
  const rawCode = typeof body.code === 'string' ? body.code.trim() : '';
  const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!rawCode || !rawPhone || !password || rawCode.length > 40 || rawPhone.length > 40 || password.length > 256) {
    return NextResponse.json({ error: 'كود التقديم ورقم الهاتف وكلمة المرور مطلوبة' }, { status: 400 });
  }
  const code = normalizeCode(rawCode);
  const phone = normalizeEgyptianMobile(rawPhone);

  const ip = clientIp(req);
  if ((await perCode.isBlocked(code)) || (await perIp.isBlocked(ip))) {
    return NextResponse.json({ error: 'محاولات كثيرة غير صحيحة. حاول مرة أخرى بعد ربع ساعة.' }, { status: 429 });
  }

  const applicant = await getApplicantByCode(code);
  if (!applicant || !phone || applicant.phone !== phone || !verifyPassword(password, applicant.password_hash)) {
    await Promise.all([perCode.recordFailure(code), perIp.recordFailure(ip)]);
    return NextResponse.json(
      { error: 'البيانات غير متطابقة. تأكد من الكود ورقم الهاتف وكلمة المرور.' },
      { status: 401 }
    );
  }
  await perCode.reset(code);
  const vendor = await getVendorById(applicant.vendor_id);
  if (!vendor || !tenantCanOperate(vendor)) {
    return NextResponse.json({ error: TENANT_INACTIVE_ERROR, code: 'tenant_inactive' }, { status: 403 });
  }

  const supervisors = await getSupervisorsByVendor(applicant.vendor_id);
  const supervisor = supervisors.find((s) => s.id === applicant.assigned_supervisor_id) ?? null;
  const notes = (await getNotesByApplicant(applicant.id)).filter((n) => n.is_public_to_applicant);

  const safeApplicant: TrackedApplicant = {
    id: applicant.id,
    vendor_id: applicant.vendor_id,
    application_code: applicant.application_code,
    full_name: applicant.full_name,
    phone: applicant.phone,
    vehicle_type: applicant.vehicle_type,
    zone_id: applicant.zone_id ?? null,
    assigned_supervisor_id: applicant.assigned_supervisor_id ?? null,
    status: applicant.status,
    project_id: applicant.project_id,
    branch_id: applicant.branch_id,
    portal_username: applicant.portal_username,
    has_portal_account: Boolean(applicant.portal_username),
    created_at: applicant.created_at,
    updated_at: applicant.updated_at,
  };

  return NextResponse.json({
    applicant: safeApplicant,
    supervisor,
    notes,
    documents: documentViewsOf(applicant, APPLICANT_FILE_LINK_TTL_SECONDS),
    token: createApplicantToken(applicant.id, applicant.password_hash),
  });
}
