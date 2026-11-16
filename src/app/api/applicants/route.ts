import { NextRequest, NextResponse } from 'next/server';
import type { ApplicantDocuments, DocumentTypeCode, VehicleType } from '@/types';
import { createApplicant, findDuplicateApplicant, getVendorById, getZonesByVendor } from '@/lib/repository';
import { checkNationalId, fullNameError, normalizeFullName, passwordError, phoneError } from '@/lib/applicant-rules';
import { normalizeEgyptianMobile } from '@/lib/egypt/mobile';
import { cairoToday } from '@/lib/egypt/national-id';
import { applicableDocuments, documentDateError, documentRequirement } from '@/lib/documents';
import { datesFor, documentRecord } from '@/lib/documents-server';
import { BodyTooLarge, clientIp, isSameOriginRequest, readMultipartForm } from '@/lib/http/request-guards';
import { createFailureLimiter } from '@/lib/security/rate-limit';
import { MAX_UPLOAD_BYTES, UPLOAD_ERROR_MESSAGES } from '@/lib/uploads/limits';
import { processUploadedFile, UploadRejected, type ProcessedUpload } from '@/lib/uploads/process';
import { deleteFile, hasRoomFor, putFile } from '@/lib/storage';
import { hashPassword } from '@/lib/security/password';
import { TENANT_INACTIVE_ERROR, tenantCanOperate } from '@/lib/platform/tenant-access';

const VEHICLES: VehicleType[] = ['motorcycle', 'scooter', 'bicycle'];

// Every submission counts, accepted or not: each one can carry ~32 MB and runs a password hash.
// Mobile carriers share addresses (CGNAT), so the per-address budget stays generous; the
// per-company budget caps what one public page can absorb in an hour.
const RATE_LIMITED = 'أرسلت طلبات كثيرة. حاول مرة أخرى بعد ساعة.';
const perIp = createFailureLimiter('apply-ip', 20, 60 * 60 * 1000);
const perVendor = createFailureLimiter('apply-vendor', 300, 60 * 60 * 1000);

/** Four documents at most, plus room for the multipart boundaries and the text fields. */
const MAX_APPLICATION_BYTES = 4 * MAX_UPLOAD_BYTES + 256 * 1024;

function fail(status: number, error: string, field?: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error, field, ...extra }, { status });
}

/**
 * POST /api/applicants (multipart/form-data) — a courier applies from a company's public page.
 * Fields: vendor_id, full_name, phone, national_id, vehicle_type, zone_id, password,
 * and per document `doc_<type>` (file) + `date_<type>` (expiry or issue date when the type has one).
 * Birth date, gender and governorate are read from the national ID here, never taken from the client.
 */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return fail(403, 'طلب غير مسموح');
  const ip = clientIp(req);
  if (await perIp.isBlocked(ip)) return fail(429, RATE_LIMITED);
  await perIp.recordFailure(ip);

  let form: FormData;
  try {
    form = await readMultipartForm(req, MAX_APPLICATION_BYTES);
  } catch (error) {
    if (error instanceof BodyTooLarge) return fail(413, 'حجم الملفات المرفقة أكبر من المسموح');
    return fail(400, 'طلب غير صالح');
  }
  const text = (name: string) => String(form.get(name) ?? '');

  const vendorId = text('vendor_id');
  if (!vendorId || vendorId.length > 80) return fail(404, 'الشركة غير موجودة');
  if (await perVendor.isBlocked(vendorId)) return fail(429, RATE_LIMITED);
  await perVendor.recordFailure(vendorId);
  const fullName = normalizeFullName(text('full_name'));
  const nameProblem = fullNameError(fullName);
  if (nameProblem) return fail(400, nameProblem, 'full_name');

  const phoneProblem = phoneError(text('phone'));
  if (phoneProblem) return fail(400, phoneProblem, 'phone');
  const phone = normalizeEgyptianMobile(text('phone'))!;

  const idCheck = checkNationalId(text('national_id'));
  if (!idCheck.ok) return fail(400, idCheck.message, 'national_id');

  const vehicle = text('vehicle_type') as VehicleType;
  if (!VEHICLES.includes(vehicle)) return fail(400, 'اختر وسيلة النقل', 'vehicle_type');

  const password = text('password');
  const passwordProblem = passwordError(password);
  if (passwordProblem) return fail(400, passwordProblem, 'password');

  const vendor = await getVendorById(vendorId);
  if (!vendor) return fail(404, 'الشركة غير موجودة');
  if (!tenantCanOperate(vendor)) return fail(403, TENANT_INACTIVE_ERROR);
  const zones = await getZonesByVendor(vendorId);
  const zoneId = text('zone_id');
  if (!zones.some((z) => z.id === zoneId)) return fail(400, 'اختر منطقة خدمة صحيحة', 'zone_id');

  const duplicate = await findDuplicateApplicant(vendorId, idCheck.id.value, phone);
  if (duplicate) {
    return fail(
      409,
      duplicate === 'national_id'
        ? 'هذا الرقم القومي قدّم من قبل لدى الشركة. تابع طلبك الحالي من صفحة المتابعة.'
        : 'رقم الموبايل هذا مسجّل في طلب سابق. تابع طلبك الحالي من صفحة المتابعة.',
      duplicate,
      { code: 'duplicate' }
    );
  }

  // Documents: check every file before storing any of them.
  const today = cairoToday();
  const accepted: { type: DocumentTypeCode; processed: ProcessedUpload; date: string }[] = [];
  for (const meta of applicableDocuments(vehicle)) {
    const field = `doc_${meta.code}`;
    const value = form.get(field);
    const provided = value !== null && typeof value !== 'string' && value.size > 0;
    if (!provided) {
      if (documentRequirement(meta.code, vehicle) === 'apply') return fail(400, `ارفع ${meta.label}`, field);
      continue;
    }
    const date = text(`date_${meta.code}`);
    const dateProblem = documentDateError(meta.dateKind, date, today);
    if (dateProblem) return fail(400, dateProblem, `date_${meta.code}`);
    try {
      accepted.push({ type: meta.code, processed: await processUploadedFile(value), date });
    } catch (error) {
      if (error instanceof UploadRejected) {
        return fail(error.code === 'tooLarge' ? 413 : 415, `${meta.label}: ${UPLOAD_ERROR_MESSAGES[error.code]}`, field);
      }
      throw error;
    }
  }

  const totalBytes = accepted.reduce((sum, item) => sum + item.processed.bytes.byteLength, 0);
  if (!hasRoomFor(totalBytes)) return fail(507, UPLOAD_ERROR_MESSAGES.storageFull);

  const documents: ApplicantDocuments = {};
  const storedIds: string[] = [];
  try {
    for (const item of accepted) {
      const fileId = await putFile(item.processed.bytes, item.processed.mimeType);
      storedIds.push(fileId);
      documents[item.type] = documentRecord(item.processed, fileId, 'applicant', datesFor(item.type, item.date));
    }
    const applicant = await createApplicant({
      vendor_id: vendorId,
      full_name: fullName,
      phone,
      password_hash: hashPassword(password),
      national_id: idCheck.id.value,
      birth_date: idCheck.id.birthDate,
      gender: idCheck.id.gender,
      governorate_code: idCheck.id.governorateCode,
      vehicle_type: vehicle,
      zone_id: zoneId,
      documents,
    });
    return NextResponse.json({ application_code: applicant.application_code, id: applicant.id }, { status: 201 });
  } catch (error) {
    await Promise.all(storedIds.map((id) => deleteFile(id)));
    throw error;
  }
}
