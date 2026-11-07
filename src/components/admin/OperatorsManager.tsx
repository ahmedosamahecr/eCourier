'use client';

import { useState } from 'react';
import { KeyRound, Plus, UserRoundCheck, UserRoundX } from 'lucide-react';
import type { PlatformOperator, PlatformRole } from '@/types';
import { cn, timeAgo } from '@/lib/utils';
import { PLATFORM_ROLES, PLATFORM_ROLE_META } from '@/lib/platform/permissions';
import { operatorEmailProblem, operatorNameProblem } from '@/lib/platform/rules';
import { adminFetch } from '@/lib/platform/client';
import { Card, SectionHeading } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Input';
import { Alert } from '@/components/ui/Alert';
import { useToast } from '@/components/ui/Toast';
import { ReasonDialog } from './ReasonDialog';
import { CredentialsHandoff, type IssuedCredentials } from './CredentialsHandoff';

type Pending =
  | { kind: 'role'; operator: PlatformOperator; role: PlatformRole }
  | { kind: 'active'; operator: PlatformOperator }
  | { kind: 'reset'; operator: PlatformOperator };

/** Platform operators (operators.manage). The signed-in operator's own row has no access actions. */
export function OperatorsManager({ selfId, initialOperators }: { selfId: string; initialOperators: PlatformOperator[] }) {
  const toast = useToast();
  const [operators, setOperators] = useState(initialOperators);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<PlatformRole | ''>('');
  const [touched, setTouched] = useState(false);
  const [adding, setAdding] = useState(false);
  const [serverError, setServerError] = useState<{ field?: string; message: string } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<IssuedCredentials | null>(null);

  const problems = { name: operatorNameProblem(name), email: operatorEmailProblem(email), role: role ? null : 'اختر الدور' };
  const valid = !problems.name && !problems.email && !problems.role;
  const fieldError = (key: 'name' | 'email' | 'role') => (touched ? problems[key] ?? undefined : undefined) ?? (serverError?.field === key ? serverError.message : undefined);

  function replace(updated: PlatformOperator) {
    setOperators((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    setServerError(null);
    if (!valid) return;
    setAdding(true);
    const result = await adminFetch<{ operator: PlatformOperator; initial_password: string }>('/api/admin/operators', { method: 'POST', body: { name, email, role } });
    setAdding(false);
    if (!result.ok) {
      if (result.error) setServerError({ field: result.field, message: result.error });
      return;
    }
    setOperators((prev) => [...prev, result.data.operator]);
    setIssued({ title: `حساب ${result.data.operator.name} جاهز`, email: result.data.operator.email, password: result.data.initial_password, loginPath: '/admin/login' });
    setName('');
    setEmail('');
    setRole('');
    setTouched(false);
  }

  async function confirmPending(reason: string) {
    if (!pending) return;
    setBusy(true);
    if (pending.kind === 'reset') {
      const result = await adminFetch<{ operator: PlatformOperator; initial_password: string }>(`/api/admin/operators/${pending.operator.id}/password`, { method: 'POST', body: { reason } });
      setBusy(false);
      setPending(null);
      if (!result.ok) return result.error && toast.error(result.error);
      replace(result.data.operator);
      setIssued({ title: `كلمة مرور مؤقتة جديدة لـ ${result.data.operator.name}`, email: result.data.operator.email, password: result.data.initial_password, loginPath: '/admin/login' });
      return;
    }
    const body = pending.kind === 'role' ? { role: pending.role, reason } : { is_active: !pending.operator.is_active, reason };
    const result = await adminFetch<PlatformOperator>(`/api/admin/operators/${pending.operator.id}`, { method: 'PATCH', body });
    setBusy(false);
    setPending(null);
    if (!result.ok) return result.error && toast.error(result.error);
    replace(result.data);
    toast.success('تم حفظ التغيير');
  }

  const dialog = (() => {
    if (!pending) return { title: '', description: '', confirmLabel: '', tone: 'primary' as const };
    const who = pending.operator.name;
    if (pending.kind === 'role') {
      return { title: `تغيير دور ${who} إلى «${PLATFORM_ROLE_META[pending.role].label}»؟`, description: PLATFORM_ROLE_META[pending.role].description, confirmLabel: 'تغيير الدور', tone: 'primary' as const };
    }
    if (pending.kind === 'reset') {
      return { title: `إعادة تعيين كلمة مرور ${who}؟`, description: 'تظهر لك كلمة مرور مؤقتة مرة واحدة، وتتوقف كل جلساته الحالية.', confirmLabel: 'إصدار كلمة مرور مؤقتة', tone: 'primary' as const };
    }
    return pending.operator.is_active
      ? { title: `تعطيل حساب ${who}؟`, description: 'لن يستطيع الدخول، وتتوقف جلساته الحالية وأي جلسة دعم فتحها فورًا.', confirmLabel: 'تعطيل', tone: 'destructive' as const }
      : { title: `تفعيل حساب ${who}؟`, description: 'سيستطيع الدخول بكلمة مروره الحالية.', confirmLabel: 'تفعيل', tone: 'primary' as const };
  })();

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-5 items-start">
      <Card className="p-6">
        <SectionHeading title="إضافة مشغّل" description="يدخل بالبريد وكلمة مرور مؤقتة تظهر لك مرة واحدة، ويغيّرها عند أول دخول." />
        <form onSubmit={add} className="space-y-4" noValidate>
          <Field label="الاسم" required error={fieldError('name')}>
            {(a11y) => <Input {...a11y} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />}
          </Field>
          <Field label="البريد الإلكتروني" required hint="اسم الدخول إلى لوحة المنصة" error={fieldError('email')}>
            {(a11y) => <Input {...a11y} type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} autoCapitalize="none" spellCheck={false} autoComplete="off" />}
          </Field>
          <Field label="الدور" required error={fieldError('role')} hint={role ? PLATFORM_ROLE_META[role].description : undefined}>
            {(a11y) => (
              <Select {...a11y} value={role} onChange={(e) => setRole(e.target.value as PlatformRole | '')}>
                <option value="">— اختر الدور —</option>
                {PLATFORM_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {PLATFORM_ROLE_META[r].label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {serverError && !serverError.field && (
            <Alert tone="danger" compact role="alert">
              {serverError.message}
            </Alert>
          )}
          <Button type="submit" className="w-full" loading={adding} disabled={touched && !valid}>
            <Plus size={16} /> إضافة المشغّل
          </Button>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="p-6 pb-4">
          <SectionHeading title="فريق المنصة" description={`${operators.length} مشغّل · ${operators.filter((o) => o.is_active).length} نشط`} className="mb-0" />
        </div>
        <div className="relative overflow-x-auto">
          <table className="w-full text-small min-w-[640px]">
            <thead>
              <tr className="text-caption text-muted-foreground bg-subtle border-y">
                <th className="text-start px-6 py-3">المشغّل</th>
                <th className="text-start px-4 py-3">الدور</th>
                <th className="text-start px-4 py-3">آخر دخول</th>
                <th className="text-start px-6 py-3">
                  <span className="sr-only">إجراءات</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {operators.map((o) => {
                const self = o.id === selfId;
                return (
                  <tr key={o.id} className={cn('border-b last:border-0 hover:bg-accent/50 transition-colors duration-150', !o.is_active && 'opacity-70')}>
                    <td className="px-6 py-3">
                      <p className="font-bold">
                        {o.name} {self && <span className="text-caption font-normal text-muted-foreground">(أنت)</span>}
                      </p>
                      <p className="text-caption font-normal text-muted-foreground">
                        <bdi dir="ltr">{o.email}</bdi>
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {!o.is_active && <span className="inline-flex h-5 items-center rounded-full bg-danger-soft px-2 text-caption text-danger-strong">معطَّل</span>}
                        {o.must_change_password && o.is_active && <span className="inline-flex h-5 items-center rounded-full border px-2 text-caption text-muted-foreground">كلمة مرور مؤقتة</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Select
                        aria-label={`دور ${o.name}`}
                        value={o.role}
                        disabled={self || !o.is_active}
                        onChange={(e) => setPending({ kind: 'role', operator: o, role: e.target.value as PlatformRole })}
                        wrapperClassName="w-40"
                        className="h-9 text-caption"
                      >
                        {PLATFORM_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {PLATFORM_ROLE_META[r].label}
                          </option>
                        ))}
                      </Select>
                    </td>
                    <td className="px-4 py-3 text-caption text-muted-foreground">{o.last_login_at ? timeAgo(o.last_login_at) : 'لم يدخل بعد'}</td>
                    <td className="px-6 py-3">
                      {!self && (
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => setPending({ kind: 'reset', operator: o })} aria-label={`إعادة تعيين كلمة مرور ${o.name}`} title="إعادة تعيين كلمة المرور">
                            <KeyRound size={16} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setPending({ kind: 'active', operator: o })}
                            aria-label={o.is_active ? `تعطيل ${o.name}` : `تفعيل ${o.name}`}
                            title={o.is_active ? 'تعطيل' : 'تفعيل'}
                          >
                            {o.is_active ? <UserRoundX size={16} /> : <UserRoundCheck size={16} />}
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <ReasonDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        onConfirm={confirmPending}
        loading={busy}
        title={dialog.title}
        description={dialog.description}
        confirmLabel={dialog.confirmLabel}
        tone={dialog.tone}
      />
      <CredentialsHandoff issued={issued} onClose={() => setIssued(null)} />
    </div>
  );
}
