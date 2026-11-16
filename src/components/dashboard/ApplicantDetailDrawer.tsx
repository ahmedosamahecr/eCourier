'use client';

import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BadgeCheck,
  Bike,
  Cake,
  Calendar,
  Check,
  ContactRound,
  Eye,
  EyeOff,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  TriangleAlert,
  UserRound,
} from 'lucide-react';
import type {
  ApplicantNote,
  ApplicantStatus,
  Branch,
  DashboardApplicant,
  DocumentTypeCode,
  DocumentView,
  Project,
  ServiceZone,
  TeamSupervisor,
} from '@/types';
import { hasPermission } from '@/lib/staff/permissions';
import type { StaffClientInfo } from '@/lib/staff/session';
import { staffErrorMessage } from '@/lib/staff/client';
import { cn, formatDate, timeAgo } from '@/lib/utils';
import { PIPELINE_ORDER, STATUS_META, VEHICLE_META } from '@/lib/constants';
import { springSnappy } from '@/lib/motion';
import { whatsappLink } from '@/lib/egypt/mobile';
import { ageOn, cairoToday, governorateName, nationalIdCheckDigit } from '@/lib/egypt/national-id';
import { formatAge, formatIsoDate, formatNationalId, GENDER_LABELS } from '@/lib/applicant-rules';
import { summarizeDocuments } from '@/lib/documents';
import { postFormWithProgress } from '@/lib/uploads/client';
import { UPLOAD_ERROR_MESSAGES } from '@/lib/uploads/limits';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Select, Textarea } from '@/components/ui/Input';
import { ApplicantStatusBadge, StatusDot, TrustBadge } from '@/components/ui/Badge';
import { Avatar, Skeleton } from '@/components/ui/Primitives';
import { Switch } from '@/components/ui/Switch';
import { useToast } from '@/components/ui/Toast';
import { DocumentList, type UploadDocumentFn } from '@/components/documents/DocumentList';
import { WorkSection } from './WorkSection';
import { PortalAccountSection } from './PortalAccountSection';
import { RecentPayslipsSection } from './RecentPayslipsSection';

export interface DrawerContext {
  zones: ServiceZone[];
  supervisors: TeamSupervisor[];
  /** The signed-in member; sections their role does not cover are not rendered (the API refuses them too). */
  staff: StaffClientInfo;
  projects: Project[];
  branches: Branch[];
  vendorSlug: string;
}

export function ApplicantDetailDrawer({
  open,
  applicant,
  zones,
  supervisors,
  staff,
  projects,
  branches,
  vendorSlug,
  onClose,
  onChangeStatus,
  onAssign,
  onApplicantUpdated,
}: DrawerContext & {
  /** Kept separate from `applicant` so the content stays visible while the sheet slides out. */
  open: boolean;
  applicant: DashboardApplicant | null;
  onClose: () => void;
  onChangeStatus: (id: string, status: ApplicantStatus) => void;
  onAssign: (id: string, supervisorId: string | null) => void;
  /** A document upload or work change updated the applicant (the board updates its card). */
  onApplicantUpdated: (applicant: DashboardApplicant) => void;
}) {
  return (
    <Sheet
      open={open && Boolean(applicant)}
      onClose={onClose}
      header={
        applicant ? (
          <div className="flex items-center gap-4 min-w-0">
            <Avatar name={applicant.full_name} size="lg" />
            <div className="min-w-0">
              <h2 className="text-h3 font-bold truncate">{applicant.full_name}</h2>
              <div className="flex items-center gap-2 mt-1">
                <bdi className="text-caption font-normal text-muted-foreground tabular-nums">{applicant.application_code}</bdi>
                <ApplicantStatusBadge status={applicant.status} size="sm" />
              </div>
            </div>
          </div>
        ) : null
      }
    >
      {applicant && (
        <DrawerBody
          key={applicant.id}
          applicant={applicant}
          zones={zones}
          supervisors={supervisors}
          staff={staff}
          projects={projects}
          branches={branches}
          vendorSlug={vendorSlug}
          onChangeStatus={onChangeStatus}
          onAssign={onAssign}
          onApplicantUpdated={onApplicantUpdated}
        />
      )}
    </Sheet>
  );
}

function DrawerBody({
  applicant,
  zones,
  supervisors,
  staff,
  projects,
  branches,
  vendorSlug,
  onChangeStatus,
  onAssign,
  onApplicantUpdated,
}: DrawerContext & {
  applicant: DashboardApplicant;
  onChangeStatus: (id: string, status: ApplicantStatus) => void;
  onAssign: (id: string, supervisorId: string | null) => void;
  onApplicantUpdated: (applicant: DashboardApplicant) => void;
}) {
  const toast = useToast();
  const today = useMemo(() => cairoToday(), []);
  const canDecide = hasPermission(staff.permissions, 'applicants.decide');
  const canSeeDocuments = hasPermission(staff.permissions, 'applicants.documents');
  const canReadPayroll = hasPermission(staff.permissions, 'payroll.read');
  const [notes, setNotes] = useState<ApplicantNote[] | null>(null);
  const [documents, setDocuments] = useState<Partial<Record<DocumentTypeCode, DocumentView>> | null>(null);
  const [newNote, setNewNote] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/applicants/${applicant.id}/notes`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data: ApplicantNote[]) => !cancelled && setNotes(data))
      .catch(() => !cancelled && setNotes([]));
    // Fresh signed links every time the file opens (only for roles that may see documents).
    if (canSeeDocuments) {
      fetch(`/api/applicants/${applicant.id}/documents`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : { documents: [] }))
        .then((data: { documents: DocumentView[] }) => {
          if (!cancelled) setDocuments(Object.fromEntries(data.documents.map((view) => [view.type, view])));
        })
        .catch(() => !cancelled && setDocuments({}));
    }
    return () => {
      cancelled = true;
    };
  }, [applicant.id, canSeeDocuments]);

  const zone = zones.find((z) => z.id === applicant.zone_id);
  const age = ageOn(applicant.birth_date, today);
  const governorate = governorateName(applicant.governorate_code);
  // Without applicants.documents the id arrives masked, so there is nothing to check.
  const checkDigitMismatch =
    canSeeDocuments && /^\d{14}$/.test(applicant.national_id) && nationalIdCheckDigit(applicant.national_id.slice(0, 13)) !== Number(applicant.national_id[13]);
  const summary = summarizeDocuments(applicant.vehicle_type, applicant.documents, today);

  const uploadDocument: UploadDocumentFn = async (type, file, date, onProgress) => {
    const body = new FormData();
    body.append('type', type);
    body.append('date', date);
    body.append('file', file, file.name);
    const response = await postFormWithProgress<{ applicant?: DashboardApplicant; document?: DocumentView; error?: string }>(
      `/api/applicants/${applicant.id}/documents`,
      body,
      onProgress
    );
    if (response.ok && response.data?.document && response.data.applicant) {
      const view = response.data.document;
      setDocuments((prev) => ({ ...(prev ?? {}), [type]: view }));
      onApplicantUpdated(response.data.applicant);
      return { ok: true, view };
    }
    return { ok: false, error: response.data?.error ?? UPLOAD_ERROR_MESSAGES.failed };
  };

  async function handleAddNote() {
    const message = newNote.trim();
    if (!message) return;
    setSending(true);
    try {
      // The author is the signed-in member; the server takes it from the session, never from the body.
      const res = await fetch(`/api/applicants/${applicant.id}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, isPublic }),
      });
      if (!res.ok) {
        const problem = await staffErrorMessage(res, 'تعذر حفظ الملاحظة');
        if (problem) toast.error(problem);
        return;
      }
      const note: ApplicantNote = await res.json();
      setNotes((prev) => [...(prev ?? []), note]);
      setNewNote('');
      toast.success(isPublic ? 'تم إرسال الرسالة للمتقدم' : 'تمت إضافة الملاحظة الداخلية');
    } catch {
      toast.error('تعذر حفظ الملاحظة');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Quick contact */}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" asChild>
          <a href={`tel:${applicant.phone}`}>
            <Phone size={16} /> اتصال
          </a>
        </Button>
        <Button variant="outline" asChild>
          <a href={whatsappLink(applicant.phone)} target="_blank" rel="noreferrer">
            <MessageCircle size={16} /> واتساب
          </a>
        </Button>
      </div>

      {/* Stage */}
      <section>
        <SectionLabel>المرحلة الحالية</SectionLabel>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {PIPELINE_ORDER.map((status) => {
            const meta = STATUS_META[status];
            const active = applicant.status === status;
            // Entering or leaving a final stage is a decision; other moves are management.
            const isDecision = status === 'activated' || status === 'rejected' || applicant.status === 'activated' || applicant.status === 'rejected';
            const locked = !active && isDecision && !canDecide;
            return (
              <button
                key={status}
                type="button"
                onClick={() => onChangeStatus(applicant.id, status)}
                aria-pressed={active}
                disabled={locked}
                title={locked ? 'التفعيل والرفض من صلاحية مسؤول التفعيلات' : undefined}
                className={cn(
                  'relative flex h-11 items-center gap-2 rounded-sm border px-3 text-caption text-start transition-colors duration-150',
                  active ? cn(meta.soft, meta.text, 'border-transparent') : 'bg-card hover:bg-accent text-foreground',
                  locked && 'opacity-50 cursor-not-allowed hover:bg-card'
                )}
              >
                {active && (
                  <motion.span
                    layoutId={`stage-ring-${applicant.id}`}
                    className={cn('absolute inset-0 rounded-sm border-2', meta.border)}
                    transition={springSnappy}
                  />
                )}
                <StatusDot status={status} />
                <span className="truncate">{meta.label}</span>
                {active && <Check size={14} className="ms-auto shrink-0" />}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-caption font-normal text-muted-foreground">
          آخر تحديث {timeAgo(applicant.updated_at)} · المتقدم يرى هذه المرحلة في بوابة التتبع.
        </p>
      </section>

      {/* Identity, read from the national ID (the id itself reaches the browser only with applicants.documents) */}
      {canSeeDocuments && (
      <section>
        <SectionLabel>الهوية (مستخرجة من الرقم القومي)</SectionLabel>
        <div className="rounded-md border bg-subtle p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-caption font-normal text-muted-foreground flex items-center gap-1">
              <ContactRound size={14} aria-hidden /> الرقم القومي
            </span>
            <span className="text-small font-bold tabular-nums tracking-wider" dir="ltr">
              {formatNationalId(applicant.national_id)}
            </span>
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-2">
            <Fact icon={<Cake size={14} />} label="تاريخ الميلاد" value={formatIsoDate(applicant.birth_date, 'short')} sub={formatAge(age)} />
            <Fact icon={<UserRound size={14} />} label="النوع" value={GENDER_LABELS[applicant.gender]} />
            <Fact
              icon={<MapPin size={14} />}
              label="محافظة الميلاد"
              value={governorate ?? `كود ${applicant.governorate_code}`}
              warn={!governorate}
            />
          </dl>
          {checkDigitMismatch && (
            <p className="mt-3 flex items-start gap-2 rounded-sm border border-warning/40 bg-warning-soft p-3 text-caption font-medium text-warning-strong">
              <TriangleAlert size={14} className="shrink-0 translate-y-px" aria-hidden />
              آخر رقم لا يطابق التحقق المعتاد. طابق الرقم مع صورة البطاقة.
            </p>
          )}
        </div>
      </section>
      )}

      {/* Details */}
      <section>
        <SectionLabel>بيانات الطلب</SectionLabel>
        <dl className="grid grid-cols-2 gap-2">
          <Info icon={<Phone size={14} />} label="رقم الموبايل" value={applicant.phone} mono />
          <Info icon={<Bike size={14} />} label="نوع المركبة" value={VEHICLE_META[applicant.vehicle_type].label} />
          <Info icon={<MapPin size={14} />} label="منطقة العمل" value={zone?.zone_name ?? 'غير محددة'} />
          <Info icon={<Calendar size={14} />} label="تاريخ التقديم" value={formatDate(applicant.created_at)} />
        </dl>
      </section>

      {/* Work: zone, project/branch, payout */}
      <section>
        <SectionLabel>العمل</SectionLabel>
        <WorkSection key={`${applicant.updated_at}-work`} applicant={applicant} zones={zones} projects={projects} branches={branches} onUpdated={onApplicantUpdated} />
      </section>

      {/* Portal account (not for rejected applicants; creating it is an activation decision) */}
      {applicant.status !== 'rejected' && canDecide && (
        <section>
          <SectionLabel>حساب البورتال</SectionLabel>
          <PortalAccountSection key={`${applicant.portal_username ?? 'none'}-portal`} applicant={applicant} portalUrl={`/v/${vendorSlug}/portal/login`} onUpdated={onApplicantUpdated} />
        </section>
      )}

      {/* Recent payslips (payroll.read) */}
      {applicant.status === 'activated' && canReadPayroll && (
        <section>
          <SectionLabel>المرتبات</SectionLabel>
          <RecentPayslipsSection applicantId={applicant.id} />
        </section>
      )}

      {/* Documents (applicants.documents) */}
      {canSeeDocuments && (
      <section>
        <div className="flex items-center justify-between gap-2 mb-3">
          <SectionLabel className="mb-0">المستندات</SectionLabel>
          {summary.complete ? (
            <TrustBadge icon={<BadgeCheck size={14} aria-hidden />}>
              {summary.uploaded}/{summary.applicable} مكتملة
            </TrustBadge>
          ) : (
            <TrustBadge tone="neutral">
              {summary.uploaded}/{summary.applicable} مرفوعة
            </TrustBadge>
          )}
        </div>
        <DocumentList
          vehicle={applicant.vehicle_type}
          documents={documents ?? {}}
          loading={documents === null}
          audience="vendor"
          canUpload
          onUpload={uploadDocument}
        />
      </section>
      )}

      {/* Supervisor: active members only, plus the currently assigned one even if deactivated */}
      <section>
        <SectionLabel>المشرف المسؤول</SectionLabel>
        <Select
          value={applicant.assigned_supervisor_id ?? ''}
          onChange={(e) => onAssign(applicant.id, e.target.value || null)}
          aria-label="تعيين مشرف"
        >
          <option value="">— بدون مشرف —</option>
          {supervisors
            .filter((s) => s.is_active || s.id === applicant.assigned_supervisor_id)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {s.phone}
                {s.is_active ? '' : ' (معطَّل)'}
              </option>
            ))}
        </Select>
        {!applicant.assigned_supervisor_id && (
          <p className="mt-2 text-caption font-normal text-muted-foreground inline-flex items-center gap-1">
            <UserRound size={12} /> المتقدم بلا مشرف لن يرى رقم تواصل في بوابة التتبع.
          </p>
        )}
      </section>

      {/* Notes */}
      <section>
        <SectionLabel>الملاحظات والرسائل</SectionLabel>
        <div className="space-y-2 mb-3">
          {notes === null ? (
            <>
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </>
          ) : notes.length === 0 ? (
            <p className="text-caption font-normal text-muted-foreground rounded-sm border border-dashed border-border-strong p-4 text-center">
              لا توجد ملاحظات بعد. الملاحظات الداخلية لا يراها المتقدم.
            </p>
          ) : (
            <AnimatePresence initial={false}>
              {notes.map((n) => (
                <motion.div
                  key={n.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn(
                    'rounded-sm p-4 text-small border',
                    n.is_public_to_applicant ? 'bg-info-soft/60 border-info/20' : 'bg-subtle'
                  )}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-caption font-bold">{n.author_name}</span>
                    <span className="inline-flex items-center gap-2 text-caption font-normal text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        {n.is_public_to_applicant ? <Eye size={12} /> : <EyeOff size={12} />}
                        {n.is_public_to_applicant ? 'ظاهر للمتقدم' : 'داخلي'}
                      </span>
                      · {timeAgo(n.created_at)}
                    </span>
                  </div>
                  <p className="text-foreground">{n.message}</p>
                </motion.div>
              ))}
            </AnimatePresence>
          )}
        </div>

        <div className="rounded-md border bg-card p-3 space-y-2">
          <Textarea
            value={newNote}
            onChange={(e) => setNewNote(e.target.value)}
            placeholder={isPublic ? 'اكتب رسالة سيراها المتقدم في بوابة التتبع…' : 'ملاحظة داخلية للفريق…'}
            aria-label="نص الملاحظة"
            className="min-h-[72px] border-0 shadow-none focus:ring-0 px-1"
          />
          <div className="flex items-center justify-between gap-3">
            <Switch checked={isPublic} onCheckedChange={setIsPublic} label={isPublic ? 'رسالة للمتقدم' : 'ملاحظة داخلية'} />
            <Button size="sm" onClick={handleAddNote} loading={sending} disabled={!newNote.trim()}>
              <Send size={16} /> {isPublic ? 'إرسال' : 'حفظ'}
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}

function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <h3 className={cn('text-caption text-muted-foreground mb-3', className)}>{children}</h3>;
}

function Fact({
  icon,
  label,
  value,
  sub,
  warn = false,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  warn?: boolean;
}) {
  return (
    <div className="rounded-sm border bg-card p-3 min-w-0">
      <dt className="text-caption font-normal text-muted-foreground flex items-center gap-1 mb-1 truncate">
        {icon} {label}
      </dt>
      <dd className={cn('text-small font-bold truncate', warn && 'text-warning-strong')}>{value}</dd>
      {sub && <dd className="text-caption font-normal text-muted-foreground">{sub}</dd>}
    </div>
  );
}

function Info({ icon, label, value, mono = false }: { icon: React.ReactNode; label: string; value: string; mono?: boolean }) {
  return (
    <div className="rounded-sm bg-subtle border px-4 py-3">
      <dt className="text-caption font-normal text-muted-foreground flex items-center gap-1 mb-1">
        {icon} {label}
      </dt>
      <dd className={cn('text-small font-semibold', mono && 'tabular-nums tracking-wide')} dir={mono ? 'ltr' : undefined}>
        {value}
      </dd>
    </div>
  );
}
