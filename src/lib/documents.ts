import type { ApplicantDocument, ApplicantDocuments, DocumentTypeCode, VehicleType } from '@/types';

/**
 * Courier documents (ported from Couriers System `src/features/riders/documents.ts` and its seed).
 * Pure rules shared by the application form, the tracking portal, the team's drawer and the API.
 */

export type DocumentDateKind = 'none' | 'expiry' | 'issue';

/**
 * apply: needed to submit the application. activate: may come later, needed before activation.
 * optional: never blocks. hidden: not asked for (e.g. a license for a bicycle).
 */
export type DocumentRequirement = 'apply' | 'activate' | 'optional' | 'hidden';

export interface DocumentTypeMeta {
  code: DocumentTypeCode;
  label: string;
  hint: string;
  dateKind: DocumentDateKind;
}

export const DOCUMENT_TYPES: readonly DocumentTypeMeta[] = [
  {
    code: 'national_id_front',
    label: 'البطاقة الشخصية (الوجه)',
    hint: 'صورة واضحة للوجه الأمامي تظهر فيها الأركان الأربعة',
    dateKind: 'none',
  },
  {
    code: 'national_id_back',
    label: 'البطاقة الشخصية (الظهر)',
    hint: 'صورة واضحة للظهر، بدون انعكاس ضوء على البيانات',
    dateKind: 'none',
  },
  {
    code: 'driving_license',
    label: 'رخصة القيادة',
    hint: 'رخصة سارية لنوع مركبتك',
    dateKind: 'expiry',
  },
  {
    code: 'criminal_record',
    label: 'الفيش الجنائي (فيش وتشبيه)',
    hint: 'صورة الشهادة كاملة وواضحة',
    dateKind: 'issue',
  },
];

export const DOCUMENT_CODES: readonly DocumentTypeCode[] = DOCUMENT_TYPES.map((type) => type.code);

export function isDocumentCode(value: unknown): value is DocumentTypeCode {
  return typeof value === 'string' && (DOCUMENT_CODES as readonly string[]).includes(value);
}

export function documentMeta(code: DocumentTypeCode): DocumentTypeMeta {
  return DOCUMENT_TYPES.find((type) => type.code === code)!;
}

export function documentRequirement(code: DocumentTypeCode, vehicle: VehicleType): DocumentRequirement {
  switch (code) {
    case 'national_id_front':
    case 'national_id_back':
      return 'apply';
    case 'driving_license':
      return vehicle === 'bicycle' ? 'hidden' : 'activate';
    case 'criminal_record':
      return 'activate';
  }
}

export const REQUIREMENT_LABELS: Record<Exclude<DocumentRequirement, 'hidden'>, string> = {
  apply: 'مطلوب للتقديم',
  activate: 'مطلوب قبل التفعيل',
  optional: 'اختياري',
};

/** The document types a courier with this vehicle is asked for, in display order. */
export function applicableDocuments(vehicle: VehicleType): DocumentTypeMeta[] {
  return DOCUMENT_TYPES.filter((type) => documentRequirement(type.code, vehicle) !== 'hidden');
}

export const DATE_LABELS: Record<Exclude<DocumentDateKind, 'none'>, string> = {
  expiry: 'تاريخ انتهاء الرخصة',
  issue: 'تاريخ إصدار الشهادة',
};

/** A document expiring within this many days is flagged. */
export const DOCUMENT_EXPIRY_WARNING_DAYS = 30;

function utcOf(isoDate: string): number {
  const [year, month, day] = isoDate.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

export function addDaysIso(isoDate: string, days: number): string {
  return new Date(utcOf(isoDate) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetweenIso(from: string, to: string): number {
  return Math.round((utcOf(to) - utcOf(from)) / 86_400_000);
}

/** "يوم واحد", "يومان", "5 أيام", "12 يومًا". */
export function formatDays(days: number): string {
  if (days === 1) return 'يوم واحد';
  if (days === 2) return 'يومان';
  if (days >= 3 && days <= 10) return `${days} أيام`;
  return `${days} يومًا`;
}

export function isRealIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** The problem with a document date, or null. Expired licenses are accepted (and shown as expired). */
export function documentDateError(kind: DocumentDateKind, date: string, today: string): string | null {
  if (kind === 'none') return null;
  if (!date) return kind === 'expiry' ? 'اكتب تاريخ انتهاء الرخصة' : 'اكتب تاريخ إصدار الشهادة';
  if (!isRealIsoDate(date) || date < '1980-01-01' || date > '2100-12-31') return 'تاريخ غير صحيح';
  if (kind === 'issue' && date > today) return 'تاريخ الإصدار لا يمكن أن يكون بعد اليوم';
  return null;
}

export type DocumentStatus = 'valid' | 'expiring' | 'expired' | 'missing' | 'not_uploaded';

export function documentStatus(
  requirement: DocumentRequirement,
  document: Pick<ApplicantDocument, 'expires_on'> | null | undefined,
  today: string
): DocumentStatus {
  if (!document) return requirement === 'apply' || requirement === 'activate' ? 'missing' : 'not_uploaded';
  if (!document.expires_on) return 'valid';
  if (document.expires_on < today) return 'expired';
  if (document.expires_on <= addDaysIso(today, DOCUMENT_EXPIRY_WARNING_DAYS)) return 'expiring';
  return 'valid';
}

export const DOCUMENT_STATUS_META: Record<DocumentStatus, { label: string; soft: string; text: string; dot: string }> = {
  valid: { label: 'تم الرفع', soft: 'bg-success-soft', text: 'text-success-strong', dot: 'bg-success' },
  expiring: { label: 'ينتهي قريبًا', soft: 'bg-warning-soft', text: 'text-warning-strong', dot: 'bg-warning' },
  expired: { label: 'منتهي الصلاحية', soft: 'bg-danger-soft', text: 'text-danger-strong', dot: 'bg-danger' },
  missing: { label: 'مطلوب', soft: 'bg-urgent-soft', text: 'text-urgent-strong', dot: 'bg-urgent' },
  not_uploaded: { label: 'اختياري', soft: 'bg-muted', text: 'text-muted-foreground', dot: 'bg-muted-foreground' },
};

/**
 * Pipeline filter by documents state. Lives here, not in the (client) board component, because the
 * pipeline page validates the `?docs=` param on the server.
 */
export type DocsFilter = 'all' | 'missing' | 'expiring' | 'expired' | 'complete';

export const DOCS_FILTERS: { value: DocsFilter; label: string }[] = [
  { value: 'all', label: 'كل حالات المستندات' },
  { value: 'missing', label: 'مستندات ناقصة' },
  { value: 'expiring', label: 'رخص تنتهي قريبًا' },
  { value: 'expired', label: 'مستندات منتهية' },
  { value: 'complete', label: 'مستندات مكتملة' },
];

export interface DocumentsSummary {
  /** Types this courier is asked for. */
  applicable: number;
  uploaded: number;
  /** Required (to apply or to activate) and not uploaded. */
  missing: number;
  expired: number;
  expiring: number;
  /** Nothing missing and nothing expired. */
  complete: boolean;
}

/** Works on stored records and on browser views alike (only presence and expiry matter). */
export function summarizeDocuments(
  vehicle: VehicleType,
  documents: ApplicantDocuments | Partial<Record<DocumentTypeCode, Pick<ApplicantDocument, 'expires_on'>>>,
  today: string
): DocumentsSummary {
  const summary: DocumentsSummary = { applicable: 0, uploaded: 0, missing: 0, expired: 0, expiring: 0, complete: false };
  for (const type of applicableDocuments(vehicle)) {
    const document = documents[type.code];
    const status = documentStatus(documentRequirement(type.code, vehicle), document, today);
    summary.applicable += 1;
    if (document) summary.uploaded += 1;
    if (status === 'missing') summary.missing += 1;
    if (status === 'expired') summary.expired += 1;
    if (status === 'expiring') summary.expiring += 1;
  }
  summary.complete = summary.missing === 0 && summary.expired === 0;
  return summary;
}
