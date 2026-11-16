'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { AnimatePresence, motion } from 'framer-motion';
import { BadgeCheck, FileCheck2, FilterX, LayoutGrid, List, Lock, MapPin, Search, Store, TriangleAlert, UserRound } from 'lucide-react';
import type { ApplicantStatus, Branch, DashboardApplicant, Project, ServiceZone, TeamSupervisor } from '@/types';
import { hasPermission } from '@/lib/staff/permissions';
import type { StaffClientInfo } from '@/lib/staff/session';
import { staffErrorMessage } from '@/lib/staff/client';
import { cn, timeAgo } from '@/lib/utils';
import { PIPELINE_ORDER, STATUS_META, VEHICLE_META } from '@/lib/constants';
import { DURATION, EASE_OUT, springSnappy } from '@/lib/motion';
import { toWesternDigits } from '@/lib/egypt/digits';
import { cairoToday } from '@/lib/egypt/national-id';
import { DOCS_FILTERS, summarizeDocuments, type DocsFilter, type DocumentsSummary } from '@/lib/documents';
import { ApplicantStatusBadge, Chip, StatusDot } from '@/components/ui/Badge';
import { Input, Select } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Avatar, EmptyState, PageHeader, SegmentedControl } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/Toast';
import { ApplicantDetailDrawer } from './ApplicantDetailDrawer';

type View = 'board' | 'list';

interface Filters {
  q: string;
  zone: string;
  supervisor: string;
  /** Project id, "none" for unassigned, or "all". */
  project: string;
  status?: ApplicantStatus;
  docs: DocsFilter;
  /** Applicant id to open in the profile sheet on arrival (deep link from the overview). */
  open?: string;
}

interface Props {
  initialApplicants: DashboardApplicant[];
  zones: ServiceZone[];
  supervisors: TeamSupervisor[];
  projects: Project[];
  branches: Branch[];
  vendorSlug: string;
  /** The signed-in member. Final-stage columns are locked without applicants.decide (the API refuses too). */
  staff: StaffClientInfo;
  initialFilters: Filters;
}

/** Branch and project names by branch id, for chips. */
export type BranchIndex = Map<string, { branch: Branch; project: Project | undefined }>;

const jsonHeaders = { 'Content-Type': 'application/json' };

function matchesDocs(filter: DocsFilter, summary: DocumentsSummary): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'missing':
      return summary.missing > 0;
    case 'expiring':
      return summary.expiring > 0;
    case 'expired':
      return summary.expired > 0;
    case 'complete':
      return summary.complete;
  }
}

const DECISION_STAGES: ApplicantStatus[] = ['activated', 'rejected'];

export function KanbanBoard({ initialApplicants, zones, supervisors, projects, branches, vendorSlug, staff, initialFilters }: Props) {
  const canDecide = hasPermission(staff.permissions, 'applicants.decide');
  const toast = useToast();
  const today = useMemo(() => cairoToday(), []);
  const [applicants, setApplicants] = useState(initialApplicants);
  const [search, setSearch] = useState(initialFilters.q);
  const [zoneFilter, setZoneFilter] = useState(initialFilters.zone);
  const [supervisorFilter, setSupervisorFilter] = useState(initialFilters.supervisor);
  const [projectFilter, setProjectFilter] = useState(initialFilters.project);
  const branchIndex = useMemo<BranchIndex>(
    () => new Map(branches.map((b) => [b.id, { branch: b, project: projects.find((p) => p.id === b.project_id) }])),
    [branches, projects]
  );
  const [statusFilter, setStatusFilter] = useState<ApplicantStatus | 'all'>(initialFilters.status ?? 'all');
  const [docsFilter, setDocsFilter] = useState<DocsFilter>(initialFilters.docs);
  const [view, setView] = useState<View>(initialFilters.status ? 'list' : 'board');
  const [activeId, setActiveId] = useState<string | null>(null);
  const deepLinked = initialFilters.open && initialApplicants.some((a) => a.id === initialFilters.open) ? initialFilters.open : null;
  const [selectedId, setSelectedId] = useState<string | null>(deepLinked);
  const [drawerOpen, setDrawerOpen] = useState(Boolean(deepLinked));
  const justDragged = useRef(false);

  // Small screens default to the list view; the board stays one tap away.
  useEffect(() => {
    if (!initialFilters.status && window.matchMedia('(max-width: 767px)').matches) setView('list');
  }, [initialFilters.status]);

  // Mouse drags after 6px; touch needs a short press so horizontal scrolling the board still works.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } })
  );

  const summaries = useMemo(
    () => new Map(applicants.map((a) => [a.id, summarizeDocuments(a.vehicle_type, a.documents, today)])),
    [applicants, today]
  );

  const filtered = useMemo(() => {
    // Arabic-Indic digits typed on an Arabic keyboard match too.
    const q = toWesternDigits(search).trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    return applicants.filter((a) => {
      const matchesSearch =
        !q ||
        a.full_name.toLowerCase().includes(q) ||
        a.application_code.toLowerCase().includes(q) ||
        (digits.length >= 3 && (a.phone.includes(digits) || a.national_id.includes(digits)));
      const matchesZone = zoneFilter === 'all' || a.zone_id === zoneFilter;
      const matchesSupervisor =
        supervisorFilter === 'all' ||
        (supervisorFilter === 'none' ? !a.assigned_supervisor_id : a.assigned_supervisor_id === supervisorFilter);
      const matchesStatus = view === 'board' || statusFilter === 'all' || a.status === statusFilter;
      const matchesProject =
        projectFilter === 'all' || (projectFilter === 'none' ? !a.project_id : a.project_id === projectFilter);
      const summary = summaries.get(a.id);
      const matchesDocuments = !summary || matchesDocs(docsFilter, summary);
      return matchesSearch && matchesZone && matchesSupervisor && matchesStatus && matchesProject && matchesDocuments;
    });
  }, [applicants, search, zoneFilter, supervisorFilter, projectFilter, statusFilter, docsFilter, view, summaries]);

  const hasFilters =
    search || zoneFilter !== 'all' || supervisorFilter !== 'all' || projectFilter !== 'all' || statusFilter !== 'all' || docsFilter !== 'all';

  function clearFilters() {
    setSearch('');
    setZoneFilter('all');
    setSupervisorFilter('all');
    setProjectFilter('all');
    setStatusFilter('all');
    setDocsFilter('all');
  }

  const selected = applicants.find((a) => a.id === selectedId) ?? null;
  const activeApplicant = applicants.find((a) => a.id === activeId) ?? null;

  // ---------- Mutations: optimistic, with rollback + toast ----------
  const changeStatus = useCallback(
    async (id: string, status: ApplicantStatus) => {
      const snapshot = applicants;
      const target = snapshot.find((a) => a.id === id);
      if (!target || target.status === status) return;
      if (!canDecide && (DECISION_STAGES.includes(status) || DECISION_STAGES.includes(target.status))) {
        toast.error('التفعيل والرفض من صلاحية مسؤول التفعيلات', 'يمكنك تحريك المتقدم بين المراحل الأخرى فقط.');
        return;
      }

      setApplicants((prev) =>
        prev.map((a) => (a.id === id ? { ...a, status, updated_at: new Date().toISOString() } : a))
      );
      try {
        const res = await fetch(`/api/applicants/${id}/status`, {
          method: 'PATCH',
          headers: jsonHeaders,
          body: JSON.stringify({ status }),
        });
        if (!res.ok) {
          const problem = await staffErrorMessage(res, 'تعذر تحديث الحالة');
          setApplicants(snapshot);
          if (problem) toast.error(problem, 'تمت إعادة البطاقة لمكانها.');
          return;
        }
        const updated: DashboardApplicant = await res.json();
        setApplicants((prev) => prev.map((a) => (a.id === id ? updated : a)));
        const summary = summaries.get(id);
        if (status === 'activated' && summary && !summary.complete) {
          toast.info(
            `تم تفعيل ${target.full_name}`,
            summary.expired > 0 ? 'تنبيه: لديه مستند منتهي الصلاحية.' : `تنبيه: ينقصه ${summary.missing} من مستندات التفعيل.`
          );
        } else {
          toast.success(`تم نقل ${target.full_name}`, `إلى «${STATUS_META[status].label}»`);
        }
      } catch {
        setApplicants(snapshot);
        toast.error('تعذر تحديث الحالة', 'تمت إعادة البطاقة لمكانها. حاول مرة أخرى.');
      }
    },
    [applicants, summaries, toast, canDecide]
  );

  const assignSupervisor = useCallback(
    async (id: string, supervisorId: string | null) => {
      const snapshot = applicants;
      setApplicants((prev) => prev.map((a) => (a.id === id ? { ...a, assigned_supervisor_id: supervisorId } : a)));
      try {
        const res = await fetch(`/api/applicants/${id}/supervisor`, {
          method: 'PATCH',
          headers: jsonHeaders,
          body: JSON.stringify({ supervisorId }),
        });
        if (!res.ok) {
          const problem = await staffErrorMessage(res, 'تعذر تعيين المشرف');
          setApplicants(snapshot);
          if (problem) toast.error(problem);
          return;
        }
        const updated: DashboardApplicant = await res.json();
        setApplicants((prev) => prev.map((a) => (a.id === id ? updated : a)));
        const name = supervisors.find((s) => s.id === supervisorId)?.name;
        toast.success(name ? `تم تعيين ${name} كمشرف` : 'تم إلغاء تعيين المشرف');
      } catch {
        setApplicants(snapshot);
        toast.error('تعذر تعيين المشرف');
      }
    },
    [applicants, supervisors, toast]
  );

  const replaceApplicant = useCallback((updated: DashboardApplicant) => {
    setApplicants((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
  }, []);

  // ---------- Drag & drop ----------
  function handleDragStart(event: DragStartEvent) {
    setActiveId(String(event.active.id));
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    setActiveId(null);
    justDragged.current = true;
    window.setTimeout(() => (justDragged.current = false), 80);
    if (!over) return;
    void changeStatus(String(active.id), over.id as ApplicantStatus);
  }

  function openApplicant(id: string) {
    if (justDragged.current) return;
    setSelectedId(id);
    setDrawerOpen(true);
  }

  function closeApplicant() {
    setDrawerOpen(false);
    // Drop the deep-link param so a refresh doesn't reopen the sheet.
    if (window.location.search.includes('open=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('open');
      window.history.replaceState(null, '', url.pathname + url.search);
    }
  }

  return (
    <BranchIndexContext.Provider value={branchIndex}>
    <div className="p-5 lg:p-8 h-full flex flex-col max-w-[1600px] mx-auto">
      <PageHeader
        title="المتقدمين"
        description={
          view === 'board'
            ? 'اسحب البطاقة بين الأعمدة لتغيير مرحلة المتقدم، أو افتحها لرؤية البيانات والمستندات.'
            : 'قائمة كل المتقدمين. غيّر المرحلة مباشرة من القائمة.'
        }
        actions={
          <SegmentedControl<View>
            ariaLabel="طريقة العرض"
            value={view}
            onChange={setView}
            options={[
              { value: 'board', label: <span className="inline-flex items-center gap-2"><LayoutGrid size={14} /> لوحة</span> },
              { value: 'list', label: <span className="inline-flex items-center gap-2"><List size={14} /> قائمة</span> },
            ]}
          />
        }
      />

      {/* Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center gap-3 mb-6">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={16} className="absolute start-4 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث بالاسم أو الكود أو الموبايل أو الرقم القومي"
            aria-label="بحث في المتقدمين"
            className="ps-10"
          />
        </div>
        <div className={cn('grid grid-cols-2 xl:flex gap-2', view === 'list' || projects.length > 0 ? 'sm:grid-cols-4' : 'sm:grid-cols-3')}>
          <Select value={zoneFilter} onChange={(e) => setZoneFilter(e.target.value)} aria-label="فلترة بالمنطقة" className="xl:w-40">
            <option value="all">كل المناطق</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>{z.zone_name}</option>
            ))}
          </Select>
          <Select value={supervisorFilter} onChange={(e) => setSupervisorFilter(e.target.value)} aria-label="فلترة بالمشرف" className="xl:w-40">
            <option value="all">كل المشرفين</option>
            <option value="none">بدون مشرف</option>
            {supervisors.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </Select>
          {projects.length > 0 && (
            <Select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} aria-label="فلترة بالمشروع" className="xl:w-40">
              <option value="all">كل المشاريع</option>
              <option value="none">غير معيّن</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </Select>
          )}
          <Select
            value={docsFilter}
            onChange={(e) => setDocsFilter(e.target.value as DocsFilter)}
            aria-label="فلترة بحالة المستندات"
            className="xl:w-48"
            wrapperClassName={view === 'board' && projects.length === 0 ? 'col-span-2 sm:col-span-1' : undefined}
          >
            {DOCS_FILTERS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </Select>
          {view === 'list' && (
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ApplicantStatus | 'all')}
              aria-label="فلترة بالحالة"
              className="xl:w-40"
            >
              <option value="all">كل المراحل</option>
              {PIPELINE_ORDER.map((s) => (
                <option key={s} value={s}>{STATUS_META[s].label}</option>
              ))}
            </Select>
          )}
        </div>
        <div className="flex items-center justify-between xl:justify-end gap-3 text-caption font-normal text-muted-foreground">
          <span className="tabular-nums whitespace-nowrap">
            <span className="font-bold text-foreground">{filtered.length}</span> من {applicants.length} متقدم
          </span>
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              <FilterX size={14} /> مسح الفلاتر
            </Button>
          )}
        </div>
      </div>

      {/* Views */}
      <AnimatePresence mode="wait" initial={false}>
        {view === 'board' ? (
          <motion.div
            key="board"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: DURATION.base, ease: EASE_OUT }}
            className="flex-1 min-h-0"
          >
            <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd} onDragCancel={() => setActiveId(null)}>
              <div className="flex gap-4 overflow-x-auto pb-4 -mx-5 px-5 lg:mx-0 lg:px-0 snap-x snap-mandatory lg:snap-none scrollbar-thin">
                {PIPELINE_ORDER.map((status) => (
                  <Column
                    key={status}
                    status={status}
                    applicants={filtered.filter((a) => a.status === status)}
                    summaries={summaries}
                    zones={zones}
                    supervisors={supervisors}
                    onOpen={openApplicant}
                    draggingId={activeId}
                    locked={!canDecide && DECISION_STAGES.includes(status)}
                  />
                ))}
              </div>
              {/* No drop animation: the card lands in its new column with its own entrance spring. */}
              <DragOverlay dropAnimation={null}>
                {activeApplicant && (
                  <div className="rotate-[1.5deg] scale-[1.03]">
                    <ApplicantCard
                      applicant={activeApplicant}
                      summary={summaries.get(activeApplicant.id)}
                      zones={zones}
                      supervisors={supervisors}
                      dragging
                    />
                  </div>
                )}
              </DragOverlay>
            </DndContext>
          </motion.div>
        ) : (
          <motion.div
            key="list"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: DURATION.base, ease: EASE_OUT }}
          >
            <ListView
              applicants={filtered}
              summaries={summaries}
              zones={zones}
              supervisors={supervisors}
              onOpen={openApplicant}
              onChangeStatus={changeStatus}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <ApplicantDetailDrawer
        open={drawerOpen}
        applicant={selected}
        zones={zones}
        supervisors={supervisors}
        staff={staff}
        projects={projects}
        branches={branches}
        vendorSlug={vendorSlug}
        onClose={closeApplicant}
        onChangeStatus={changeStatus}
        onAssign={assignSupervisor}
        onApplicantUpdated={replaceApplicant}
      />
    </div>
    </BranchIndexContext.Provider>
  );
}

// ============================================================
// Branch chip (reads the board's branch index, so cards need no extra props)
// ============================================================
const BranchIndexContext = createContext<BranchIndex>(new Map());

function BranchChip({ branchId }: { branchId: string | null }) {
  const index = useContext(BranchIndexContext);
  const entry = branchId ? index.get(branchId) : undefined;
  if (!entry) return null;
  return (
    <Chip tone="brand" className="max-w-full">
      <Store size={12} />
      <span className="truncate">{entry.project ? `${entry.project.name} · ${entry.branch.name}` : entry.branch.name}</span>
    </Chip>
  );
}

// ============================================================
// Documents chip
// ============================================================
function DocsChip({ summary }: { summary: DocumentsSummary | undefined }) {
  if (!summary) return null;
  // Complete files read as verified (teal); expiry problems use the warning and danger states.
  const tone =
    summary.expired > 0
      ? 'bg-danger-soft text-danger-strong'
      : summary.expiring > 0
        ? 'bg-warning-soft text-warning-strong'
        : summary.complete
          ? 'bg-teal-soft text-teal-strong'
          : 'border border-border-strong bg-card text-muted-foreground';
  const label =
    summary.expired > 0 ? 'رخصة منتهية' : summary.expiring > 0 ? 'رخصة تنتهي قريبًا' : `${summary.uploaded}/${summary.applicable}`;
  const spoken = [
    `المستندات: ${summary.uploaded} من ${summary.applicable}`,
    summary.missing > 0 ? `ناقص ${summary.missing}` : null,
    summary.expired > 0 ? 'رخصة منتهية' : null,
    summary.expiring > 0 ? 'رخصة تنتهي خلال 30 يومًا' : null,
  ]
    .filter(Boolean)
    .join('، ');
  const Icon = summary.expired > 0 || summary.expiring > 0 ? TriangleAlert : summary.complete ? BadgeCheck : FileCheck2;

  return (
    <span
      title={spoken}
      className={cn('inline-flex h-6 items-center gap-1 rounded-xs px-2 text-caption font-medium whitespace-nowrap tabular-nums', tone)}
    >
      <Icon size={12} aria-hidden />
      <span aria-hidden>{label}</span>
      <span className="sr-only">{spoken}</span>
    </span>
  );
}

// ============================================================
// Column
// ============================================================
function Column({
  status,
  applicants,
  summaries,
  zones,
  supervisors,
  onOpen,
  draggingId,
  locked = false,
}: {
  status: ApplicantStatus;
  applicants: DashboardApplicant[];
  summaries: Map<string, DocumentsSummary>;
  zones: ServiceZone[];
  supervisors: TeamSupervisor[];
  onOpen: (id: string) => void;
  draggingId: string | null;
  /** Not a drop target for this member (final stages without applicants.decide). */
  locked?: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status, disabled: locked });
  const meta = STATUS_META[status];

  return (
    <section
      ref={setNodeRef}
      aria-label={`${meta.label} (${applicants.length})`}
      className={cn(
        'w-[280px] shrink-0 snap-start rounded-md bg-muted p-2 flex flex-col transition-[box-shadow,background-color] duration-200 ease-out',
        isOver && 'bg-primary-soft shadow-ring',
        locked && draggingId !== null && 'opacity-50'
      )}
    >
      <header className="flex items-center justify-between px-2 py-2 mb-1">
        <h3 className="inline-flex items-center gap-2 text-small font-bold" title={locked ? 'التفعيل والرفض من صلاحية مسؤول التفعيلات' : undefined}>
          <StatusDot status={status} />
          {meta.label}
          {locked && <Lock size={12} aria-label="مقفول لدورك" className="text-muted-foreground" />}
        </h3>
        <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-card px-2 text-caption tabular-nums shadow-xs">
          {applicants.length}
        </span>
      </header>

      <div className="flex flex-col gap-2 min-h-[120px] flex-1">
        <AnimatePresence initial={false}>
          {applicants.map((a) => (
            <DraggableCard
              key={a.id}
              applicant={a}
              summary={summaries.get(a.id)}
              zones={zones}
              supervisors={supervisors}
              onOpen={onOpen}
              dimmed={draggingId === a.id}
              fixed={locked}
            />
          ))}
        </AnimatePresence>
        {applicants.length === 0 && (
          <div
            className={cn(
              'flex-1 rounded-sm border border-dashed border-border-strong flex items-center justify-center text-caption font-normal text-muted-foreground py-8 transition-colors duration-150',
              isOver && 'border-primary text-primary-strong'
            )}
          >
            {isOver ? 'أفلت هنا' : 'لا يوجد متقدمون'}
          </div>
        )}
      </div>
    </section>
  );
}

// ============================================================
// Draggable wrapper
// ============================================================
function DraggableCard({
  applicant,
  summary,
  zones,
  supervisors,
  onOpen,
  dimmed,
  fixed = false,
}: {
  applicant: DashboardApplicant;
  summary: DocumentsSummary | undefined;
  zones: ServiceZone[];
  supervisors: TeamSupervisor[];
  onOpen: (id: string) => void;
  dimmed: boolean;
  /** Leaving a final stage is a decision this member may not take: the card opens but does not drag. */
  fixed?: boolean;
}) {
  const { attributes, listeners, setNodeRef } = useDraggable({ id: applicant.id, disabled: fixed });

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: dimmed ? 0.35 : 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15 } }}
      transition={springSnappy}
    >
      <div
        ref={setNodeRef}
        {...listeners}
        {...attributes}
        aria-label={`${applicant.full_name} — ${STATUS_META[applicant.status].label}`}
        onClick={() => onOpen(applicant.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onOpen(applicant.id);
        }}
        className={cn(
          'rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          fixed ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
        )}
      >
        <ApplicantCard applicant={applicant} summary={summary} zones={zones} supervisors={supervisors} />
      </div>
    </motion.div>
  );
}

// ============================================================
// Card
// ============================================================
export function ApplicantCard({
  applicant,
  summary,
  zones,
  supervisors,
  dragging = false,
}: {
  applicant: DashboardApplicant;
  summary: DocumentsSummary | undefined;
  zones: ServiceZone[];
  supervisors: TeamSupervisor[];
  dragging?: boolean;
}) {
  const zone = zones.find((z) => z.id === applicant.zone_id);
  const supervisor = supervisors.find((s) => s.id === applicant.assigned_supervisor_id);

  return (
    <article
      className={cn(
        'group rounded-sm border bg-card p-3 shadow-xs transition-[box-shadow,border-color] duration-200 ease-out',
        dragging ? 'shadow-lg border-primary/40' : 'hover:shadow-md hover:border-border-strong'
      )}
    >
      <div className="flex items-start gap-3">
        <Avatar name={applicant.full_name} size="md" />
        <div className="flex-1 min-w-0">
          <p className="text-small font-bold truncate">{applicant.full_name}</p>
          <p className="text-caption font-normal text-muted-foreground tabular-nums">
            <bdi>{applicant.application_code}</bdi>
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1">
        <Chip>
          <MapPin size={12} /> {zone?.zone_name ?? 'بدون منطقة'}
        </Chip>
        <Chip>{VEHICLE_META[applicant.vehicle_type].label}</Chip>
        <DocsChip summary={summary} />
        <BranchChip branchId={applicant.branch_id} />
      </div>

      <div className="mt-3 pt-3 border-t flex items-center justify-between gap-2">
        {supervisor ? (
          <span className="inline-flex items-center gap-2 text-caption font-medium text-foreground min-w-0">
            <Avatar name={supervisor.name} size="xs" />
            <span className="truncate">{supervisor.name}</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-caption font-normal text-muted-foreground">
            <UserRound size={12} /> بدون مشرف
          </span>
        )}
        <span className="text-caption font-normal text-muted-foreground whitespace-nowrap">{timeAgo(applicant.created_at)}</span>
      </div>
    </article>
  );
}

// ============================================================
// List view
// ============================================================
function ListView({
  applicants,
  summaries,
  zones,
  supervisors,
  onOpen,
  onChangeStatus,
}: {
  applicants: DashboardApplicant[];
  summaries: Map<string, DocumentsSummary>;
  zones: ServiceZone[];
  supervisors: TeamSupervisor[];
  onOpen: (id: string) => void;
  onChangeStatus: (id: string, status: ApplicantStatus) => void;
}) {
  if (applicants.length === 0) {
    return (
      <EmptyState
        pattern="parcel"
        title="لا توجد نتائج"
        description="جرّب تغيير الفلاتر أو البحث بكود التقديم أو الرقم القومي."
        className="mt-2"
      />
    );
  }

  return (
    <div className="rounded-md border bg-card shadow-sm overflow-hidden">
      {/* Shared table header */}
      <div className="hidden xl:grid grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_176px] gap-4 px-5 py-3 text-caption text-muted-foreground border-b bg-subtle">
        <span>المتقدم</span>
        <span>المنطقة</span>
        <span>المشرف</span>
        <span>المستندات</span>
        <span>المرحلة</span>
      </div>
      <motion.ul initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.03 } } }}>
        <AnimatePresence initial={false}>
          {applicants.map((a) => {
            const zone = zones.find((z) => z.id === a.zone_id);
            const supervisor = supervisors.find((s) => s.id === a.assigned_supervisor_id);
            const summary = summaries.get(a.id);
            return (
              <motion.li
                key={a.id}
                layout
                variants={{ hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0 } }}
                exit={{ opacity: 0 }}
                className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_176px] gap-2 xl:gap-4 items-center px-5 py-4 border-b last:border-0 hover:bg-accent/60 transition-colors duration-150"
              >
                <button
                  type="button"
                  onClick={() => onOpen(a.id)}
                  className="flex items-center gap-3 text-start min-w-0 rounded-sm focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Avatar name={a.full_name} size="md" />
                  <span className="min-w-0">
                    <span className="block text-small font-bold truncate">{a.full_name}</span>
                    <span className="block text-caption font-normal text-muted-foreground tabular-nums truncate">
                      <bdi>{a.application_code}</bdi> · {VEHICLE_META[a.vehicle_type].label} · {timeAgo(a.created_at)}
                    </span>
                  </span>
                </button>
                <span className="text-small text-foreground hidden xl:block truncate">{zone?.zone_name ?? '—'}</span>
                <span className="text-small text-foreground hidden xl:flex items-center gap-2 truncate">
                  {supervisor ? (
                    <>
                      <Avatar name={supervisor.name} size="xs" />
                      <span className="truncate">{supervisor.name}</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">بدون مشرف</span>
                  )}
                </span>
                <span className="hidden xl:block">
                  <DocsChip summary={summary} />
                </span>
                <div className="flex items-center justify-between xl:justify-end gap-3">
                  <span className="xl:hidden flex flex-wrap items-center gap-1">
                    <ApplicantStatusBadge status={a.status} size="sm" />
                    <DocsChip summary={summary} />
                  </span>
                  <Select
                    value={a.status}
                    onChange={(e) => onChangeStatus(a.id, e.target.value as ApplicantStatus)}
                    aria-label={`مرحلة ${a.full_name}`}
                    className={cn('h-9 text-caption', STATUS_META[a.status].soft, STATUS_META[a.status].text, 'border-transparent')}
                  >
                    {PIPELINE_ORDER.map((s) => (
                      <option key={s} value={s}>{STATUS_META[s].label}</option>
                    ))}
                  </Select>
                </div>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </motion.ul>
    </div>
  );
}
