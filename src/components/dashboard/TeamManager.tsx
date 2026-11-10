'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, Crown, KeyRound, Pencil, Plus, Trash2, UserRoundX } from 'lucide-react';
import type { SupervisorRole, TeamSupervisor } from '@/types';
import { cn, timeAgo } from '@/lib/utils';
import { ROLE_META, SUPERVISOR_ROLES } from '@/lib/staff/permissions';
import type { StaffClientInfo } from '@/lib/staff/session';
import { staffErrorMessage } from '@/lib/staff/client';
import { emailProblem, nameProblem, phoneProblem, roleProblem } from '@/lib/staff/team-rules';
import { Card, SectionHeading } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Input';
import { Alert } from '@/components/ui/Alert';
import { Avatar, EmptyState } from '@/components/ui/Primitives';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

const jsonHeaders = { 'Content-Type': 'application/json' };

interface MemberForm {
  name: string;
  phone: string;
  email: string;
  role: SupervisorRole | '';
}

const EMPTY_FORM: MemberForm = { name: '', phone: '', email: '', role: '' };

function formProblems(form: MemberForm): Partial<Record<keyof MemberForm, string>> {
  const problems: Partial<Record<keyof MemberForm, string>> = {};
  const name = nameProblem(form.name);
  const phone = phoneProblem(form.phone);
  const email = emailProblem(form.email);
  const role = roleProblem(form.role);
  if (name) problems.name = name;
  if (phone) problems.phone = phone;
  if (email) problems.email = email;
  if (role) problems.role = role;
  return problems;
}

/** Shown once after creating a member or resetting their password. */
interface IssuedPassword {
  memberName: string;
  email: string;
  password: string;
  reset: boolean;
}

/**
 * The company's team: members, their roles and access. Only members with team.manage reach this
 * panel; the owner row and the signed-in member's own row carry fewer actions (see the API rules).
 */
export function TeamManager({ staff, initialSupervisors }: { staff: StaffClientInfo; initialSupervisors: TeamSupervisor[] }) {
  const toast = useToast();
  const [members, setMembers] = useState(initialSupervisors);
  const [form, setForm] = useState<MemberForm>(EMPTY_FORM);
  const [touched, setTouched] = useState(false);
  const [adding, setAdding] = useState(false);
  const [serverProblem, setServerProblem] = useState<{ field?: string; message: string } | null>(null);
  const [issued, setIssued] = useState<IssuedPassword | null>(null);
  const [editing, setEditing] = useState<TeamSupervisor | null>(null);
  const [pendingDelete, setPendingDelete] = useState<TeamSupervisor | null>(null);
  const [pendingToggle, setPendingToggle] = useState<TeamSupervisor | null>(null);
  const [pendingReset, setPendingReset] = useState<TeamSupervisor | null>(null);
  const [busy, setBusy] = useState(false);

  const problems = formProblems(form);
  const canAdd = Object.keys(problems).length === 0;

  function replaceMember(updated: TeamSupervisor) {
    setMembers((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
  }

  async function failure(res: Response, fallback: string): Promise<{ field?: string; message: string } | null> {
    const body = (await res
      .clone()
      .json()
      .catch(() => ({}))) as { error?: string; field?: string };
    const message = await staffErrorMessage(res, fallback);
    if (message === null) return null;
    return { field: body.field, message };
  }

  async function addMember(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    setServerProblem(null);
    if (!canAdd) return;
    setAdding(true);
    try {
      const res = await fetch('/api/supervisors', { method: 'POST', headers: jsonHeaders, body: JSON.stringify(form) });
      if (!res.ok) {
        const problem = await failure(res, 'تعذر إضافة العضو');
        if (problem) setServerProblem(problem);
        return;
      }
      const data = (await res.json()) as { supervisor: TeamSupervisor; initial_password: string };
      setMembers((prev) => [...prev, data.supervisor]);
      setIssued({ memberName: data.supervisor.name, email: data.supervisor.email ?? '', password: data.initial_password, reset: false });
      setForm(EMPTY_FORM);
      setTouched(false);
      toast.success(`تمت إضافة ${data.supervisor.name} للفريق`);
    } catch {
      setServerProblem({ message: 'تعذر الاتصال بالخادم. حاول مرة أخرى.' });
    } finally {
      setAdding(false);
    }
  }

  async function toggleActive() {
    if (!pendingToggle) return;
    const target = pendingToggle;
    setBusy(true);
    try {
      const res = await fetch(`/api/supervisors/${target.id}`, { method: 'PATCH', headers: jsonHeaders, body: JSON.stringify({ is_active: !target.is_active }) });
      if (!res.ok) {
        const problem = await failure(res, 'تعذر تغيير حالة الحساب');
        if (problem) toast.error(problem.message);
        return;
      }
      const updated = (await res.json()) as TeamSupervisor;
      replaceMember(updated);
      toast.success(updated.is_active ? `تم تفعيل حساب ${updated.name}` : `تم تعطيل حساب ${updated.name}`, updated.is_active ? undefined : 'لن يستطيع الدخول من الآن، وجلساته الحالية توقفت.');
    } catch {
      toast.error('تعذر الاتصال بالخادم');
    } finally {
      setBusy(false);
      setPendingToggle(null);
    }
  }

  async function resetPassword() {
    if (!pendingReset) return;
    const target = pendingReset;
    setBusy(true);
    try {
      const res = await fetch(`/api/supervisors/${target.id}/password`, { method: 'POST' });
      if (!res.ok) {
        const problem = await failure(res, 'تعذر إعادة تعيين كلمة المرور');
        if (problem) toast.error(problem.message);
        return;
      }
      const data = (await res.json()) as { supervisor: TeamSupervisor; initial_password: string };
      replaceMember(data.supervisor);
      setIssued({ memberName: data.supervisor.name, email: data.supervisor.email ?? '', password: data.initial_password, reset: true });
    } catch {
      toast.error('تعذر الاتصال بالخادم');
    } finally {
      setBusy(false);
      setPendingReset(null);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setBusy(true);
    try {
      const res = await fetch(`/api/supervisors/${target.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const problem = await failure(res, 'تعذر حذف العضو');
        if (problem) toast.error(problem.message);
        return;
      }
      setMembers((prev) => prev.filter((m) => m.id !== target.id));
      toast.success(`تم حذف ${target.name}`);
    } catch {
      toast.error('تعذر الاتصال بالخادم');
    } finally {
      setBusy(false);
      setPendingDelete(null);
    }
  }

  const activeCount = members.filter((m) => m.is_active).length;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-5 items-start">
      <Card className="p-6">
        <SectionHeading title="إضافة عضو للفريق" description="يدخل العضو بالبريد وكلمة مرور مؤقتة تظهر لك مرة واحدة، ويغيّرها عند أول دخول." />
        <form onSubmit={addMember} className="space-y-4" noValidate>
          <Field label="الاسم" required error={touched ? problems.name ?? (serverProblem?.field === 'name' ? serverProblem.message : undefined) : undefined}>
            {(a11y) => <Input {...a11y} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مثال: محمود عبد الرازق" autoComplete="off" />}
          </Field>
          <Field label="رقم الموبايل" required hint="يظهر للمندوب في بوابة التتبع عند تعيينه مشرفًا" error={touched ? problems.phone ?? (serverProblem?.field === 'phone' ? serverProblem.message : undefined) : undefined}>
            {(a11y) => (
              <Input {...a11y} type="tel" inputMode="numeric" dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="01xxxxxxxxx" className="tabular-nums" autoComplete="off" />
            )}
          </Field>
          <Field label="البريد الإلكتروني" required hint="هو اسم الدخول إلى اللوحة" error={touched ? problems.email ?? (serverProblem?.field === 'email' ? serverProblem.message : undefined) : serverProblem?.field === 'email' ? serverProblem.message : undefined}>
            {(a11y) => (
              <Input {...a11y} type="email" inputMode="email" dir="ltr" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="name@company.com" autoCapitalize="none" spellCheck={false} autoComplete="off" />
            )}
          </Field>
          <Field label="الدور" required error={touched ? problems.role : undefined} hint={form.role ? ROLE_META[form.role].description : 'اختر ما يستطيع العضو فعله في اللوحة'}>
            {(a11y) => (
              <Select {...a11y} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as SupervisorRole | '' })}>
                <option value="">— اختر الدور —</option>
                {SUPERVISOR_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_META[role].label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {serverProblem && !serverProblem.field && (
            <Alert tone="danger" compact role="alert">
              {serverProblem.message}
            </Alert>
          )}
          <Button type="submit" className="w-full" loading={adding} disabled={touched && !canAdd}>
            <Plus size={16} /> إضافة للفريق
          </Button>
        </form>
      </Card>

      <Card className="p-6">
        <SectionHeading title="أعضاء الفريق" description={`${members.length} عضو · ${activeCount} نشط`} />
        {members.length === 0 ? (
          <EmptyState pattern="parcel" compact title="لا يوجد أعضاء" description="أضف عضوًا واحدًا على الأقل." />
        ) : (
          <ul className="divide-y">
            <AnimatePresence initial={false}>
              {members.map((m) => (
                <MemberRow
                  key={m.id}
                  member={m}
                  isSelf={m.id === staff.id}
                  onEdit={() => setEditing(m)}
                  onToggle={() => setPendingToggle(m)}
                  onReset={() => setPendingReset(m)}
                  onDelete={() => setPendingDelete(m)}
                />
              ))}
            </AnimatePresence>
          </ul>
        )}
      </Card>

      <EditMemberDialog member={editing} isSelf={editing?.id === staff.id} onClose={() => setEditing(null)} onSaved={replaceMember} />

      <IssuedPasswordDialog issued={issued} onClose={() => setIssued(null)} />

      <ConfirmDialog
        tone={pendingToggle?.is_active ? 'destructive' : 'primary'}
        open={Boolean(pendingToggle)}
        onClose={() => setPendingToggle(null)}
        onConfirm={toggleActive}
        loading={busy}
        title={pendingToggle?.is_active ? `تعطيل حساب ${pendingToggle?.name ?? ''}؟` : `تفعيل حساب ${pendingToggle?.name ?? ''}؟`}
        description={
          pendingToggle?.is_active
            ? 'لن يستطيع الدخول إلى اللوحة، وأي جلسة مفتوحة له تتوقف فورًا. بياناته والمتقدمون المعيّنون له يبقون كما هم، ويمكنك إعادة تفعيله لاحقًا.'
            : 'سيستطيع الدخول مرة أخرى بكلمة مروره الحالية.'
        }
        confirmLabel={pendingToggle?.is_active ? 'تعطيل' : 'تفعيل'}
      />

      <ConfirmDialog
        tone="primary"
        open={Boolean(pendingReset)}
        onClose={() => setPendingReset(null)}
        onConfirm={resetPassword}
        loading={busy}
        title={`إعادة تعيين كلمة مرور ${pendingReset?.name ?? ''}؟`}
        description="ستظهر لك كلمة مرور مؤقتة جديدة مرة واحدة لتسليمها له، وتتوقف جلساته الحالية. يطلب منه النظام اختيار كلمة مرور جديدة عند الدخول."
        confirmLabel="إصدار كلمة مرور مؤقتة"
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        loading={busy}
        title={`حذف ${pendingDelete?.name ?? ''} من الفريق`}
        description="حذف نهائي. المتقدمون المعيّنون له سيصبحون بدون مشرف. إن كنت تريد منعه من الدخول مؤقتًا فقط، عطّل حسابه بدلًا من حذفه."
      />
    </div>
  );
}

function MemberRow({
  member,
  isSelf,
  onEdit,
  onToggle,
  onReset,
  onDelete,
}: {
  member: TeamSupervisor;
  isSelf: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onReset: () => void;
  onDelete: () => void;
}) {
  const accessLocked = member.is_owner || isSelf;
  return (
    <motion.li layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className={cn('py-3', !member.is_active && 'opacity-70')}>
      <div className="flex items-start gap-3">
        <Avatar name={member.name} size="md" className={cn(!member.is_active && 'grayscale')} />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-small font-bold truncate">{member.name}</p>
            {isSelf && <span className="text-caption font-normal text-muted-foreground">(أنت)</span>}
            <span className="inline-flex items-center gap-1 h-5 px-2 rounded-full bg-primary-soft text-primary-strong text-caption">
              {member.is_owner && <Crown size={11} aria-hidden />}
              {member.is_owner ? 'المالك' : ROLE_META[member.role].label}
            </span>
            {!member.is_active && (
              <span className="inline-flex items-center gap-1 h-5 px-2 rounded-full bg-danger-soft text-danger-strong text-caption">
                <UserRoundX size={11} aria-hidden /> معطَّل
              </span>
            )}
            {member.must_change_password && member.is_active && (
              <span className="inline-flex items-center h-5 px-2 rounded-full border text-caption text-muted-foreground">كلمة مرور مؤقتة</span>
            )}
          </div>
          <p className="text-caption font-normal text-muted-foreground truncate" dir="ltr">
            {member.email ?? '—'} · <span className="tabular-nums">{member.phone}</span>
          </p>
          <p className="text-caption font-normal text-muted-foreground">
            {member.last_login_at ? `آخر دخول ${timeAgo(member.last_login_at)}` : 'لم يسجّل الدخول بعد'}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <RowAction label={`تعديل ${member.name}`} onClick={onEdit}>
            <Pencil size={16} />
          </RowAction>
          {!isSelf && (
            <RowAction label={`إعادة تعيين كلمة مرور ${member.name}`} onClick={onReset}>
              <KeyRound size={16} />
            </RowAction>
          )}
          {!accessLocked && (
            <RowAction label={member.is_active ? `تعطيل ${member.name}` : `تفعيل ${member.name}`} onClick={onToggle} tone={member.is_active ? 'danger' : 'default'}>
              {member.is_active ? <UserRoundX size={16} /> : <Check size={16} />}
            </RowAction>
          )}
          {!accessLocked && (
            <RowAction label={`حذف ${member.name}`} onClick={onDelete} tone="danger">
              <Trash2 size={16} />
            </RowAction>
          )}
        </div>
      </div>
    </motion.li>
  );
}

function RowAction({ label, onClick, tone = 'default', children }: { label: string; onClick: () => void; tone?: 'default' | 'danger'; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        'size-9 rounded-sm text-muted-foreground flex items-center justify-center transition-colors duration-150',
        tone === 'danger' ? 'hover:bg-danger-soft hover:text-danger-strong' : 'hover:bg-accent hover:text-foreground'
      )}
    >
      {children}
    </button>
  );
}

function EditMemberDialog({ member, isSelf, onClose, onSaved }: { member: TeamSupervisor | null; isSelf: boolean; onClose: () => void; onSaved: (m: TeamSupervisor) => void }) {
  // Keyed on the member id so the form resets when a different member opens.
  return member ? <EditMemberForm key={member.id} member={member} isSelf={isSelf} onClose={onClose} onSaved={onSaved} /> : null;
}

function EditMemberForm({ member, isSelf, onClose, onSaved }: { member: TeamSupervisor; isSelf: boolean; onClose: () => void; onSaved: (m: TeamSupervisor) => void }) {
  const toast = useToast();
  const [form, setForm] = useState<MemberForm>({ name: member.name, phone: member.phone, email: member.email ?? '', role: member.role });
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverProblem, setServerProblem] = useState<{ field?: string; message: string } | null>(null);
  const accessLocked = member.is_owner || isSelf;
  const problems = formProblems(form);
  const valid = Object.keys(problems).length === 0;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    setServerProblem(null);
    if (!valid) return;
    const patch: Record<string, unknown> = {};
    if (form.name.trim() !== member.name) patch.name = form.name;
    if (form.phone.replace(/\s|-/g, '') !== member.phone) patch.phone = form.phone;
    if (form.email.trim().toLowerCase() !== (member.email ?? '')) patch.email = form.email;
    if (!accessLocked && form.role !== member.role) patch.role = form.role;
    if (Object.keys(patch).length === 0) {
      onClose();
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/supervisors/${member.id}`, { method: 'PATCH', headers: jsonHeaders, body: JSON.stringify(patch) });
      if (!res.ok) {
        const body = (await res.clone().json().catch(() => ({}))) as { field?: string };
        const message = await staffErrorMessage(res, 'تعذر حفظ التعديل');
        if (message) setServerProblem({ field: body.field, message });
        return;
      }
      const updated = (await res.json()) as TeamSupervisor;
      onSaved(updated);
      toast.success('تم حفظ التعديل');
      onClose();
    } catch {
      setServerProblem({ message: 'تعذر الاتصال بالخادم. حاول مرة أخرى.' });
    } finally {
      setSaving(false);
    }
  }

  const err = (key: keyof MemberForm) => (touched ? problems[key] : undefined) ?? (serverProblem?.field === key ? serverProblem.message : undefined);

  return (
    <Modal
      open
      onClose={onClose}
      title={`تعديل ${member.name}`}
      description={accessLocked ? (member.is_owner ? 'مالك الحساب يحتفظ بالصلاحية الكاملة دائمًا.' : 'لا يمكنك تغيير دورك بنفسك؛ يغيّره عضو آخر بصلاحية كاملة.') : undefined}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            إلغاء
          </Button>
          <Button type="submit" form="edit-member-form" loading={saving}>
            <Check size={16} /> حفظ
          </Button>
        </>
      }
    >
      <form id="edit-member-form" onSubmit={save} className="space-y-4" noValidate>
        <Field label="الاسم" required error={err('name')}>
          {(a11y) => <Input {...a11y} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}
        </Field>
        <Field label="رقم الموبايل" required error={err('phone')}>
          {(a11y) => <Input {...a11y} type="tel" inputMode="numeric" dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="tabular-nums" />}
        </Field>
        <Field label="البريد الإلكتروني" required hint="اسم الدخول" error={err('email')}>
          {(a11y) => <Input {...a11y} type="email" inputMode="email" dir="ltr" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoCapitalize="none" spellCheck={false} />}
        </Field>
        <Field label="الدور" required error={err('role')} hint={form.role ? ROLE_META[form.role].description : undefined}>
          {(a11y) => (
            <Select {...a11y} value={form.role} disabled={accessLocked} onChange={(e) => setForm({ ...form, role: e.target.value as SupervisorRole | '' })}>
              {SUPERVISOR_ROLES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_META[role].label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {serverProblem && !serverProblem.field && (
          <Alert tone="danger" compact role="alert">
            {serverProblem.message}
          </Alert>
        )}
      </form>
    </Modal>
  );
}

function IssuedPasswordDialog({ issued, onClose }: { issued: IssuedPassword | null; onClose: () => void }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(`البريد: ${issued.email}\nكلمة المرور المؤقتة: ${issued.password}\nالدخول: ${window.location.origin}/dashboard/login`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('تعذر النسخ', 'انسخ كلمة المرور يدويًا.');
    }
  }

  return (
    <Modal
      open={Boolean(issued)}
      onClose={onClose}
      title={issued?.reset ? `كلمة مرور مؤقتة جديدة لـ ${issued.memberName}` : `حساب ${issued?.memberName ?? ''} جاهز`}
      description="سلّم هذه البيانات للعضو بنفسك. لن تُعرض كلمة المرور مرة أخرى؛ إن ضاعت أعد تعيينها من هنا."
      footer={
        <>
          <Button variant="outline" onClick={copy}>
            {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'تم النسخ' : 'نسخ بيانات الدخول'}
          </Button>
          <Button onClick={onClose}>تم</Button>
        </>
      }
    >
      {issued && (
        <div className="space-y-3">
          <div className="rounded-md border bg-subtle p-4 space-y-2">
            <div className="flex items-center justify-between gap-3 text-small">
              <span className="text-muted-foreground">البريد</span>
              <bdi className="font-medium" dir="ltr">
                {issued.email}
              </bdi>
            </div>
            <div className="flex items-center justify-between gap-3 text-small">
              <span className="text-muted-foreground">كلمة المرور المؤقتة</span>
              <bdi className="font-bold tracking-widest tabular-nums text-h3" dir="ltr">
                {issued.password}
              </bdi>
            </div>
          </div>
          <Alert tone="warning" compact>
            يطلب النظام من العضو اختيار كلمة مرور جديدة عند أول دخول.
          </Alert>
        </div>
      )}
    </Modal>
  );
}
