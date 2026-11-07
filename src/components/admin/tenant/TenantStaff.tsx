'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Crown, KeyRound, UserRoundCheck, UserRoundX } from 'lucide-react';
import type { TeamSupervisor } from '@/types';
import { cn, timeAgo } from '@/lib/utils';
import { ROLE_META } from '@/lib/staff/permissions';
import { adminFetch } from '@/lib/platform/client';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/Toast';
import { ReasonDialog } from '../ReasonDialog';
import { CredentialsHandoff, type IssuedCredentials } from '../CredentialsHandoff';
import { TD, TH, THEAD_ROW, TR } from '../kit';

type Pending = { kind: 'reset' | 'active'; member: TeamSupervisor };

/**
 * A tenant's staff (screens.md §3b, §10): read-only, plus the two emergency actions (reset password,
 * deactivate/reactivate). Creating staff stays the tenant's own action in /dashboard.
 */
export function StaffTable({ staff, companyNames, canEmergency, showTenant = false }: { staff: TeamSupervisor[]; companyNames?: Record<string, string>; canEmergency: boolean; showTenant?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<IssuedCredentials | null>(null);

  async function confirm(reason: string) {
    if (!pending) return;
    const { kind, member } = pending;
    setBusy(true);
    if (kind === 'reset') {
      const result = await adminFetch<{ member: TeamSupervisor; initial_password: string }>(`/api/admin/staff/${member.id}/password`, { method: 'POST', body: { reason } });
      setBusy(false);
      setPending(null);
      if (!result.ok) return result.error && toast.error(result.error);
      setIssued({ title: `كلمة مرور مؤقتة لـ ${member.name}`, email: member.email ?? '', password: result.data.initial_password, loginPath: '/dashboard/login' });
      router.refresh();
      return;
    }
    const result = await adminFetch<{ member: TeamSupervisor }>(`/api/admin/staff/${member.id}`, { method: 'PATCH', body: { is_active: !member.is_active, reason } });
    setBusy(false);
    setPending(null);
    if (!result.ok) return result.error && toast.error(result.error);
    toast.success(result.data.member.is_active ? `تم تفعيل ${member.name}` : `تم تعطيل ${member.name}`);
    router.refresh();
  }

  if (staff.length === 0) return <EmptyState compact className="m-4" title="لا يوجد أعضاء" />;

  const member = pending?.member;
  return (
    <>
      <div className="relative overflow-x-auto">
        <table className="w-full text-small min-w-[720px]">
          <thead>
            <tr className={THEAD_ROW}>
              <th className={TH}>العضو</th>
              {showTenant && <th className={TH}>الشركة</th>}
              <th className={TH}>الدور</th>
              <th className={TH}>الحالة</th>
              <th className={TH}>آخر دخول</th>
              {canEmergency && <th className={TH}><span className="sr-only">إجراءات</span></th>}
            </tr>
          </thead>
          <tbody>
            {staff.map((s) => (
              <tr key={s.id} className={cn(TR, !s.is_active && 'opacity-70')}>
                <td className={TD}>
                  <p className="font-semibold">{s.name}</p>
                  {/* The block stays RTL (aligned under the name); only the address inside is LTR. */}
                  <p className="text-caption text-muted-foreground">
                    <bdi dir="ltr">{s.email ?? '—'}</bdi>
                  </p>
                </td>
                {showTenant && (
                  <td className={TD}>
                    <a href={`/admin/tenants/${s.vendor_id}`} className="text-primary-strong hover:underline">
                      {companyNames?.[s.vendor_id] ?? s.vendor_id}
                    </a>
                  </td>
                )}
                <td className={TD}>
                  <span className="inline-flex items-center gap-1">
                    {s.is_owner && <Crown size={12} aria-label="المالك" className="text-primary-strong" />}
                    {s.is_owner ? 'المالك' : ROLE_META[s.role].label}
                  </span>
                </td>
                <td className={TD}>
                  <span className={cn('inline-flex h-6 items-center rounded-full px-2 text-caption', s.is_active ? 'bg-success-soft text-success-strong' : 'bg-danger-soft text-danger-strong')}>
                    {s.is_active ? 'نشط' : 'معطَّل'}
                  </span>
                  {s.must_change_password && s.is_active && <span className="block mt-1 text-caption text-muted-foreground">كلمة مرور مؤقتة</span>}
                </td>
                <td className={cn(TD, 'text-caption text-muted-foreground')}>{s.last_login_at ? timeAgo(s.last_login_at) : 'لم يدخل بعد'}</td>
                {canEmergency && (
                  <td className={TD}>
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" title="إعادة تعيين كلمة المرور" aria-label={`إعادة تعيين كلمة مرور ${s.name}`} onClick={() => setPending({ kind: 'reset', member: s })}>
                        <KeyRound size={16} />
                      </Button>
                      <Button size="sm" variant="ghost" title={s.is_active ? 'تعطيل' : 'تفعيل'} aria-label={s.is_active ? `تعطيل ${s.name}` : `تفعيل ${s.name}`} onClick={() => setPending({ kind: 'active', member: s })}>
                        {s.is_active ? <UserRoundX size={16} /> : <UserRoundCheck size={16} />}
                      </Button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ReasonDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        onConfirm={confirm}
        loading={busy}
        tone={pending?.kind === 'active' && member?.is_active ? 'destructive' : 'primary'}
        title={!member ? '' : pending?.kind === 'reset' ? `إعادة تعيين كلمة مرور ${member.name}؟` : member.is_active ? `تعطيل حساب ${member.name}؟` : `تفعيل حساب ${member.name}؟`}
        description={
          pending?.kind === 'reset'
            ? 'تظهر لك كلمة مرور مؤقتة مرة واحدة لتسليمها بعد التحقق من هوية صاحبها، وتتوقف كل جلساته الحالية فورًا.'
            : member?.is_active
              ? 'لن يستطيع الدخول للوحة الشركة، وتتوقف جلساته الحالية فورًا.'
              : 'سيستطيع الدخول بكلمة مروره الحالية.'
        }
        confirmLabel={pending?.kind === 'reset' ? 'إصدار كلمة مرور مؤقتة' : member?.is_active ? 'تعطيل' : 'تفعيل'}
      >
        {member?.is_owner && pending?.kind === 'active' && member.is_active && (
          <Alert tone="warning" compact>
            هذا مالك الشركة. تعطيله يترك الشركة بلا مالك نشط. إن كان الحساب مخترقًا فإعادة تعيين كلمة المرور تُنهي كل جلساته وتكفي غالبًا.
          </Alert>
        )}
      </ReasonDialog>
      <CredentialsHandoff issued={issued} onClose={() => setIssued(null)} />
    </>
  );
}
