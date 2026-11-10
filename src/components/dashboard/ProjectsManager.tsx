'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Archive, ArchiveRestore, Building2, ChevronDown, GitBranch, MapPin, Pencil, Plus, Store } from 'lucide-react';
import type { Branch, PayTerms, Project, ServiceZone } from '@/types';
import { cn } from '@/lib/utils';
import { DURATION, EASE_OUT } from '@/lib/motion';
import { describeTerms } from '@/lib/payroll/format';
import { Card, SectionHeading } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Chip } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/Primitives';
import { Switch } from '@/components/ui/Switch';
import { Alert } from '@/components/ui/Alert';
import { useToast } from '@/components/ui/Toast';
import { PayTermsEditor, parseTermsForm, formToTermsBody, termsToForm, type PayTermsFormValues } from '@/components/payroll/PayTermsEditor';

const jsonHeaders = { 'Content-Type': 'application/json' };

/** Maps API error responses to field errors, plus a toast for anything else. */
async function readApiError(res: Response): Promise<{ field: string | null; message: string }> {
  try {
    const data = (await res.json()) as { error?: string; field?: string };
    return { field: data.field ?? null, message: data.error ?? 'حدث خطأ' };
  } catch {
    return { field: null, message: 'حدث خطأ' };
  }
}

export function ProjectsManager({
  vendorId,
  initialProjects,
  initialBranches,
  zones,
  courierCounts,
}: {
  vendorId: string;
  initialProjects: Project[];
  initialBranches: Branch[];
  zones: ServiceZone[];
  /** Activated couriers per branch id. */
  courierCounts: Record<string, number>;
}) {
  const [projects, setProjects] = useState(initialProjects);
  const [branches, setBranches] = useState(initialBranches);
  const [editing, setEditing] = useState<{ mode: 'create' } | { mode: 'edit'; project: Project } | null>(null);
  const [branchEditing, setBranchEditing] = useState<{ project: Project; branch: Branch | null } | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const toast = useToast();

  const visible = projects.filter((p) => showArchived || p.is_active);

  async function toggleProject(project: Project) {
    const res = await fetch(`/api/projects/${project.id}`, { method: 'PATCH', headers: jsonHeaders, body: JSON.stringify({ is_active: !project.is_active }) });
    if (!res.ok) return toast.error('تعذر تغيير حالة المشروع');
    const updated: Project = await res.json();
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    toast.success(updated.is_active ? `تمت إعادة «${updated.name}»` : `تمت أرشفة «${updated.name}»`, updated.is_active ? undefined : 'المناديب المعيّنون عليه يحتفظون بتاريخهم.');
  }

  async function toggleBranch(branch: Branch) {
    const res = await fetch(`/api/branches/${branch.id}`, { method: 'PATCH', headers: jsonHeaders, body: JSON.stringify({ is_active: !branch.is_active }) });
    if (!res.ok) return toast.error('تعذر تغيير حالة الفرع');
    const updated: Branch = await res.json();
    setBranches((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    toast.success(updated.is_active ? `تمت إعادة فرع «${updated.name}»` : `تمت أرشفة فرع «${updated.name}»`);
  }

  return (
    <div className="space-y-5">
      <Card className="p-6">
        <SectionHeading
          title="المشاريع والفروع"
          description="كل عميل تورّد له مناديب هو مشروع، وله فروع بمناطق مختلفة. شروط المحاسبة تُحدد للمشروع، وأي فرع يمكنه تجاوزها."
          action={
            <Button onClick={() => setEditing({ mode: 'create' })}>
              <Plus size={16} /> مشروع جديد
            </Button>
          }
        />

        {projects.length === 0 ? (
          <EmptyState
            pattern="parcel"
            icon={<Building2 size={20} />}
            title="لا توجد مشاريع بعد"
            description="أضف أول مشروع (مثل Amazon Now) وحدد شروط محاسبته، ثم أضف فروعه."
            action={
              <Button onClick={() => setEditing({ mode: 'create' })}>
                <Plus size={16} /> إضافة مشروع
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            {visible.map((project) => (
              <ProjectRow
                key={project.id}
                project={project}
                branches={branches.filter((b) => b.project_id === project.id)}
                zones={zones}
                courierCounts={courierCounts}
                onEdit={() => setEditing({ mode: 'edit', project })}
                onToggle={() => toggleProject(project)}
                onAddBranch={() => setBranchEditing({ project, branch: null })}
                onEditBranch={(branch) => setBranchEditing({ project, branch })}
                onToggleBranch={toggleBranch}
              />
            ))}
            {projects.some((p) => !p.is_active) && (
              <button type="button" onClick={() => setShowArchived((v) => !v)} className="text-caption text-muted-foreground hover:text-foreground min-h-9 inline-flex items-center gap-1">
                <Archive size={14} /> {showArchived ? 'إخفاء المشاريع المؤرشفة' : `عرض المشاريع المؤرشفة (${projects.filter((p) => !p.is_active).length})`}
              </button>
            )}
          </div>
        )}
      </Card>

      <ProjectDialog
        state={editing}
        vendorId={vendorId}
        onClose={() => setEditing(null)}
        onSaved={(project, created) => {
          setProjects((prev) => (created ? [...prev, project] : prev.map((p) => (p.id === project.id ? project : p))));
          setEditing(null);
        }}
      />
      <BranchDialog
        state={branchEditing}
        zones={zones}
        onClose={() => setBranchEditing(null)}
        onSaved={(branch, created) => {
          setBranches((prev) => (created ? [...prev, branch] : prev.map((b) => (b.id === branch.id ? branch : b))));
          setBranchEditing(null);
        }}
      />
    </div>
  );
}

// ============================================================
// One project with its branches
// ============================================================
function ProjectRow({
  project,
  branches,
  zones,
  courierCounts,
  onEdit,
  onToggle,
  onAddBranch,
  onEditBranch,
  onToggleBranch,
}: {
  project: Project;
  branches: Branch[];
  zones: ServiceZone[];
  courierCounts: Record<string, number>;
  onEdit: () => void;
  onToggle: () => void;
  onAddBranch: () => void;
  onEditBranch: (branch: Branch) => void;
  onToggleBranch: (branch: Branch) => void;
}) {
  const [open, setOpen] = useState(true);
  const couriers = branches.reduce((sum, b) => sum + (courierCounts[b.id] ?? 0), 0);

  return (
    <div className={cn('rounded-md border bg-card', !project.is_active && 'opacity-70')}>
      <div className="flex items-start gap-3 p-4">
        <span className="size-10 shrink-0 rounded-sm bg-navy text-on-navy flex items-center justify-center">
          <Store size={18} />
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-body font-bold">{project.name}</h3>
            {!project.is_active && <Chip tone="outline">مؤرشف</Chip>}
            <Chip>{branches.filter((b) => b.is_active).length} فرع</Chip>
            <Chip>{couriers} مندوب</Chip>
          </div>
          <p className="text-caption font-normal text-muted-foreground mt-1">الافتراضي: {describeTerms(project.default_terms)}</p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button variant="ghost" size="icon-sm" onClick={onEdit} aria-label={`تعديل ${project.name}`}>
            <Pencil size={16} />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={onToggle} aria-label={project.is_active ? `أرشفة ${project.name}` : `إعادة ${project.name}`}>
            {project.is_active ? <Archive size={16} /> : <ArchiveRestore size={16} />}
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label="الفروع">
            <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: DURATION.base }} className="inline-flex">
              <ChevronDown size={16} />
            </motion.span>
          </Button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: DURATION.base, ease: EASE_OUT }} className="overflow-hidden">
            <div className="border-t bg-subtle px-4 py-3 space-y-2">
              {branches.length === 0 && <p className="text-caption font-normal text-muted-foreground py-2">لا توجد فروع. أضف فرعًا لتعيين المناديب عليه.</p>}
              {branches.map((branch) => {
                const zone = zones.find((z) => z.id === branch.zone_id);
                return (
                  <div key={branch.id} className={cn('flex items-start gap-3 rounded-sm border bg-card px-3 py-2', !branch.is_active && 'opacity-60')}>
                    <GitBranch size={16} className="mt-1 text-muted-foreground shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-small font-semibold">{branch.name}</span>
                        {zone && (
                          <Chip>
                            <MapPin size={12} /> {zone.zone_name}
                          </Chip>
                        )}
                        <Chip tone={branch.terms_override ? 'brand' : 'outline'}>{branch.terms_override ? 'شروط خاصة' : 'يتبع المشروع'}</Chip>
                        {!branch.is_active && <Chip tone="outline">مؤرشف</Chip>}
                        <span className="text-caption font-normal text-muted-foreground">{courierCounts[branch.id] ?? 0} مندوب</span>
                      </div>
                      {branch.terms_override && <p className="text-caption font-normal text-muted-foreground mt-1">{describeTerms(branch.terms_override)}</p>}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button variant="ghost" size="icon-sm" onClick={() => onEditBranch(branch)} aria-label={`تعديل فرع ${branch.name}`}>
                        <Pencil size={16} />
                      </Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => onToggleBranch(branch)} aria-label={branch.is_active ? `أرشفة فرع ${branch.name}` : `إعادة فرع ${branch.name}`}>
                        {branch.is_active ? <Archive size={16} /> : <ArchiveRestore size={16} />}
                      </Button>
                    </div>
                  </div>
                );
              })}
              {project.is_active && (
                <Button variant="outline" size="sm" onClick={onAddBranch}>
                  <Plus size={16} /> إضافة فرع
                </Button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ============================================================
// Project dialog
// ============================================================
function ProjectDialog({
  state,
  vendorId,
  onClose,
  onSaved,
}: {
  state: { mode: 'create' } | { mode: 'edit'; project: Project } | null;
  vendorId: string;
  onClose: () => void;
  onSaved: (project: Project, created: boolean) => void;
}) {
  const key = state ? (state.mode === 'edit' ? state.project.id : 'new') : 'closed';
  return (
    <Modal open={Boolean(state)} onClose={onClose} title={state?.mode === 'edit' ? `تعديل ${state.project.name}` : 'مشروع جديد'} description="اسم المشروع وشروط المحاسبة الافتراضية لفروعه." className="max-w-2xl">
      {state && <ProjectForm key={key} state={state} vendorId={vendorId} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

function ProjectForm({
  state,
  vendorId,
  onClose,
  onSaved,
}: {
  state: { mode: 'create' } | { mode: 'edit'; project: Project };
  vendorId: string;
  onClose: () => void;
  onSaved: (project: Project, created: boolean) => void;
}) {
  const project = state.mode === 'edit' ? state.project : null;
  const toast = useToast();
  const [name, setName] = useState(project?.name ?? '');
  const [clientName, setClientName] = useState(project?.client_name ?? '');
  const [terms, setTerms] = useState<PayTermsFormValues>(termsToForm(project?.default_terms));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function save() {
    const next: Record<string, string> = {};
    if (name.trim().length < 2) next.name = 'اسم المشروع مطلوب';
    const parsed = parseTermsForm(terms, 'default_terms');
    if (parsed.error) next[parsed.error.field] = parsed.error.message;
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const body = { vendorId, name, client_name: clientName, default_terms: formToTermsBody(terms) };
      const res = project
        ? await fetch(`/api/projects/${project.id}`, { method: 'PATCH', headers: jsonHeaders, body: JSON.stringify(body) })
        : await fetch('/api/projects', { method: 'POST', headers: jsonHeaders, body: JSON.stringify(body) });
      if (!res.ok) {
        const err = await readApiError(res);
        if (err.field) setErrors({ [err.field]: err.message });
        else toast.error(err.message);
        return;
      }
      const saved: Project = await res.json();
      toast.success(project ? 'تم تحديث المشروع' : `تمت إضافة مشروع «${saved.name}»`, project ? 'الشروط الجديدة تُطبّق على التقفيلات القادمة فقط.' : undefined);
      onSaved(saved, !project);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="اسم المشروع" required error={errors.name} hint="كما يظهر للفريق وللمندوب">
          {(a11y) => <Input {...a11y} value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: Amazon Now" />}
        </Field>
        <Field label="اسم العميل في التقفيلة" hint="يظهر في سطر «بونص العميل»، مثل أمازون">
          {(a11y) => <Input {...a11y} value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder={name || 'اسم العميل'} />}
        </Field>
      </div>
      <div>
        <p className="text-small font-semibold mb-3">شروط المحاسبة الافتراضية</p>
        <PayTermsEditor idPrefix="default_terms" values={terms} onChange={setTerms} errors={errors} disabled={saving} />
      </div>
      {project && <Alert tone="info" compact>تغيير الشروط لا يغيّر التقفيلات المحفوظة. لتطبيقها على أسبوع مفتوح استخدم «تحديث الشروط من الفرع» في صفحة المرتبات.</Alert>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose} disabled={saving}>
          إلغاء
        </Button>
        <Button onClick={save} loading={saving}>
          {project ? 'حفظ التعديلات' : 'إضافة المشروع'}
        </Button>
      </div>
    </div>
  );
}

// ============================================================
// Branch dialog
// ============================================================
function BranchDialog({
  state,
  zones,
  onClose,
  onSaved,
}: {
  state: { project: Project; branch: Branch | null } | null;
  zones: ServiceZone[];
  onClose: () => void;
  onSaved: (branch: Branch, created: boolean) => void;
}) {
  const key = state ? state.branch?.id ?? `new-${state.project.id}` : 'closed';
  return (
    <Modal
      open={Boolean(state)}
      onClose={onClose}
      title={state?.branch ? `تعديل فرع ${state.branch.name}` : `فرع جديد في ${state?.project.name ?? ''}`}
      description="اسم الفرع، المنطقة التي يخدمها، وهل يتبع شروط المشروع أم له شروطه."
      className="max-w-2xl"
    >
      {state && <BranchForm key={key} project={state.project} branch={state.branch} zones={zones} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

function BranchForm({
  project,
  branch,
  zones,
  onClose,
  onSaved,
}: {
  project: Project;
  branch: Branch | null;
  zones: ServiceZone[];
  onClose: () => void;
  onSaved: (branch: Branch, created: boolean) => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(branch?.name ?? '');
  const [zoneId, setZoneId] = useState(branch?.zone_id ?? '');
  const [custom, setCustom] = useState(Boolean(branch?.terms_override));
  const [terms, setTerms] = useState<PayTermsFormValues>(termsToForm(branch?.terms_override ?? project.default_terms));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function save() {
    const next: Record<string, string> = {};
    if (name.trim().length < 2) next.name = 'اسم الفرع مطلوب';
    let override: PayTerms | null = null;
    if (custom) {
      const parsed = parseTermsForm(terms, 'terms_override');
      if (parsed.error) next[parsed.error.field] = parsed.error.message;
      override = parsed.terms;
    }
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const body = { name, zone_id: zoneId || null, terms_override: custom ? formToTermsBody(terms) : null };
      const res = branch
        ? await fetch(`/api/branches/${branch.id}`, { method: 'PATCH', headers: jsonHeaders, body: JSON.stringify(body) })
        : await fetch(`/api/projects/${project.id}/branches`, { method: 'POST', headers: jsonHeaders, body: JSON.stringify(body) });
      if (!res.ok) {
        const err = await readApiError(res);
        if (err.field) setErrors({ [err.field]: err.message });
        else toast.error(err.message);
        return;
      }
      const saved: Branch = await res.json();
      void override;
      toast.success(branch ? 'تم تحديث الفرع' : `تمت إضافة فرع «${saved.name}»`);
      onSaved(saved, !branch);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="اسم الفرع" required error={errors.name}>
          {(a11y) => <Input {...a11y} value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: مدينة نصر" />}
        </Field>
        <Field label="المنطقة التي يخدمها" hint="تُقترح تلقائيًا عند تعيين مندوب من هذه المنطقة" error={errors.zone_id}>
          {(a11y) => (
            <Select {...a11y} value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
              <option value="">بدون منطقة محددة</option>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.zone_name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>

      <div className="rounded-md border p-4 space-y-4">
        <Switch checked={custom} onCheckedChange={setCustom} label={custom ? 'شروط محاسبة خاصة بهذا الفرع' : `يتبع شروط ${project.name}`} />
        {custom ? (
          <PayTermsEditor idPrefix="terms_override" values={terms} onChange={setTerms} errors={errors} disabled={saving} />
        ) : (
          <p className="text-caption font-normal text-muted-foreground">{describeTerms(project.default_terms)}</p>
        )}
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose} disabled={saving}>
          إلغاء
        </Button>
        <Button onClick={save} loading={saving}>
          {branch ? 'حفظ التعديلات' : 'إضافة الفرع'}
        </Button>
      </div>
    </div>
  );
}
