/**
 * Website writes (design.md D4, D5, D10, D14). Every draft edit runs under the store lock and the
 * draft revision check; publish, discard and restore are audited. Server only.
 */
import { normalizeEgyptianMobile } from '@/lib/egypt/mobile';
import { audit, type AuditActor } from '@/lib/platform/service';
import { LEAD_STATUSES, MAX_SITE_VERSIONS, type LeadStatus, type SiteContent, type SiteDocument, type SiteLead } from './types';
import { changedParts, type OpResult } from './operations';
import { newSiteId, readLeads, readSiteDocument, saveLeads, saveSiteDocument, withSiteLock } from './store';

export type SiteResult<T> = { ok: true; value: T } | { ok: false; status: number; error: string; field?: string; errors?: Record<string, string>; code?: string };

export const STALE_REVISION: SiteResult<never> = {
  ok: false,
  status: 409,
  code: 'stale_revision',
  error: 'المسودة اتعدّلت من شاشة أخرى. حدّث الصفحة لتحصل على آخر نسخة.',
};

export function hasUnpublishedChanges(document: SiteDocument): boolean {
  return JSON.stringify(document.draft) !== JSON.stringify(document.published);
}

/** Applies one edit to the draft if `revision` is the current one; bumps the revision. */
export async function editDraft(actor: AuditActor, revision: unknown, edit: (draft: SiteContent) => OpResult<SiteContent> | SiteResult<SiteContent>): Promise<SiteResult<SiteDocument>> {
  return withSiteLock(async () => {
    const document = await readSiteDocument();
    if (revision !== document.draft_revision) return STALE_REVISION;
    const result = edit(document.draft);
    if (!result.ok) return result;
    const next: SiteDocument = { ...document, draft: result.value, draft_revision: document.draft_revision + 1, draft_updated_at: new Date().toISOString(), draft_updated_by: actor.label };
    if (!(await saveSiteDocument(next, document.draft_revision))) return STALE_REVISION;
    return { ok: true, value: next };
  });
}

export async function publishDraft(actor: AuditActor, revision: unknown, rawNote: unknown): Promise<SiteResult<SiteDocument>> {
  const note = typeof rawNote === 'string' ? rawNote.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
  const outcome = await withSiteLock(async (): Promise<SiteResult<{ document: SiteDocument; parts: string[] }>> => {
    const document = await readSiteDocument();
    if (revision !== document.draft_revision) return STALE_REVISION;
    const parts = changedParts(document.published, document.draft);
    if (parts.length === 0) return { ok: false, status: 409, error: 'لا توجد تعديلات لنشرها' };
    const now = new Date().toISOString();
    const version = { id: newSiteId('ver'), content: structuredClone(document.draft), note: note || null, published_at: now, published_by: actor.label };
    const next: SiteDocument = {
      ...document,
      published: structuredClone(document.draft),
      published_at: now,
      published_by: actor.label,
      versions: [version, ...document.versions].slice(0, MAX_SITE_VERSIONS),
    };
    if (!(await saveSiteDocument(next, document.draft_revision))) return STALE_REVISION;
    return { ok: true, value: { document: next, parts } };
  });
  if (!outcome.ok) return outcome;
  const { document, parts } = outcome.value;
  await audit(actor, 'site.published', {
    targetType: 'site',
    targetId: document.versions[0].id,
    summary: `نشر الموقع: ${parts.slice(0, 6).join('، ')}${parts.length > 6 ? ` و${parts.length - 6} غيرها` : ''}`,
    reason: note || null,
    details: { parts },
  });
  return { ok: true, value: document };
}

export async function discardDraft(actor: AuditActor, revision: unknown): Promise<SiteResult<SiteDocument>> {
  const outcome = await withSiteLock(async (): Promise<SiteResult<SiteDocument>> => {
    const document = await readSiteDocument();
    if (revision !== document.draft_revision) return STALE_REVISION;
    if (!hasUnpublishedChanges(document)) return { ok: false, status: 409, error: 'لا توجد تعديلات غير منشورة' };
    const next: SiteDocument = { ...document, draft: structuredClone(document.published), draft_revision: document.draft_revision + 1, draft_updated_at: new Date().toISOString(), draft_updated_by: actor.label };
    if (!(await saveSiteDocument(next, document.draft_revision))) return STALE_REVISION;
    return { ok: true, value: next };
  });
  if (outcome.ok) await audit(actor, 'site.draft_discarded', { targetType: 'site', targetId: 'draft', summary: 'تجاهل تعديلات الموقع غير المنشورة والعودة للنسخة المنشورة' });
  return outcome;
}

export async function restoreVersion(actor: AuditActor, revision: unknown, versionId: string): Promise<SiteResult<SiteDocument>> {
  let restoredAt = '';
  const outcome = await withSiteLock(async (): Promise<SiteResult<SiteDocument>> => {
    const document = await readSiteDocument();
    if (revision !== document.draft_revision) return STALE_REVISION;
    const version = document.versions.find((v) => v.id === versionId);
    if (!version) return { ok: false, status: 404, error: 'النسخة غير موجودة' };
    restoredAt = version.published_at;
    const next: SiteDocument = { ...document, draft: structuredClone(version.content), draft_revision: document.draft_revision + 1, draft_updated_at: new Date().toISOString(), draft_updated_by: actor.label };
    if (!(await saveSiteDocument(next, document.draft_revision))) return STALE_REVISION;
    return { ok: true, value: next };
  });
  if (outcome.ok) {
    await audit(actor, 'site.version_restored', { targetType: 'site', targetId: versionId, summary: `استرجاع نسخة الموقع المنشورة في ${restoredAt.slice(0, 10)} إلى المسودة`, details: { version_id: versionId } });
  }
  return outcome;
}

// ---------------- Leads ----------------
export interface LeadInput {
  name: string;
  company: string;
  phone: string;
  email: string | null;
  fleet_size: string | null;
  message: string | null;
  page: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const oneLine = (raw: unknown, max: number) => (typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, max + 1) : '');

/** The public form's input. `website` is a honeypot: people never fill it, bots usually do. */
export function readLeadInput(raw: unknown): SiteResult<LeadInput> & { honeypot?: boolean } {
  const body = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  if (typeof body.website === 'string' && body.website.trim()) return { ok: false, status: 400, error: 'طلب غير صالح', honeypot: true };
  const name = oneLine(body.name, 80);
  if (name.length < 3 || name.length > 80) return { ok: false, status: 400, error: 'اكتب اسمك (3 أحرف على الأقل)', field: 'name' };
  const company = oneLine(body.company, 80);
  if (company.length < 2 || company.length > 80) return { ok: false, status: 400, error: 'اكتب اسم الشركة', field: 'company' };
  const phone = normalizeEgyptianMobile(typeof body.phone === 'string' ? body.phone : '');
  if (!phone) return { ok: false, status: 400, error: 'رقم موبايل مصري غير صحيح', field: 'phone' };
  const email = oneLine(body.email, 120);
  if (email && (email.length > 120 || !EMAIL.test(email))) return { ok: false, status: 400, error: 'بريد إلكتروني غير صحيح', field: 'email' };
  const fleet = oneLine(body.fleet_size, 20);
  if (fleet.length > 20) return { ok: false, status: 400, error: 'عدد المناديب أطول من المسموح', field: 'fleet_size' };
  const message = typeof body.message === 'string' ? body.message.replace(/\r\n?/g, '\n').trim() : '';
  if (message.length > 1000) return { ok: false, status: 400, error: 'الرسالة أطول من 1000 حرف', field: 'message' };
  const page = typeof body.page === 'string' && /^\/[a-z0-9/-]{0,60}$/.test(body.page) ? body.page : '/';
  return { ok: true, value: { name, company, phone, email: email || null, fleet_size: fleet || null, message: message || null, page } };
}

export async function addLead(input: LeadInput): Promise<SiteLead> {
  return withSiteLock(async () => {
    const leads = await readLeads();
    const now = new Date().toISOString();
    const lead: SiteLead = { id: newSiteId('lead'), ...input, status: 'new', created_at: now, updated_at: now, updated_by: null };
    await saveLeads([lead, ...leads]);
    return lead;
  });
}

export async function updateLeadStatus(actor: AuditActor, id: string, status: unknown): Promise<SiteResult<SiteLead>> {
  if (typeof status !== 'string' || !(LEAD_STATUSES as readonly string[]).includes(status)) return { ok: false, status: 400, error: 'حالة غير صالحة', field: 'status' };
  const outcome = await withSiteLock(async (): Promise<SiteResult<{ lead: SiteLead; before: LeadStatus }>> => {
    const leads = await readLeads();
    const index = leads.findIndex((l) => l.id === id);
    if (index < 0) return { ok: false, status: 404, error: 'الطلب غير موجود' };
    const before = leads[index].status;
    const lead: SiteLead = { ...leads[index], status: status as LeadStatus, updated_at: new Date().toISOString(), updated_by: actor.label };
    const next = [...leads];
    next[index] = lead;
    await saveLeads(next);
    return { ok: true, value: { lead, before } };
  });
  if (!outcome.ok) return outcome;
  const { lead, before } = outcome.value;
  if (before !== lead.status) {
    await audit(actor, 'site.lead_updated', {
      targetType: 'lead',
      targetId: lead.id,
      summary: `طلب تواصل من ${lead.company}: ${LEAD_STATUS_LABELS[before]} ← ${LEAD_STATUS_LABELS[lead.status]}`,
      details: { status: { before, after: lead.status } },
    });
  }
  return { ok: true, value: lead };
}

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = { new: 'جديد', contacted: 'تم التواصل', closed: 'مغلق' };
