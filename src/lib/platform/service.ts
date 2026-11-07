/**
 * Every platform write (design.md §5.2): validate the transition, write through the repository,
 * then append the audit event describing it. Routes stay thin and never write audit events
 * themselves, so no high-impact mutation can happen without its log entry.
 */
import type { PlatformAuditAction, PlatformAuditEvent, PlatformRole, SuperAdmin, Vendor } from '@/types';
import {
  appendAuditEvent,
  createSuperAdmin,
  getSuperAdmins,
  setSuperAdminPassword,
  updateSuperAdmin,
  updateVendor,
  type SuperAdminPatch,
} from '@/lib/repository';
import { generateInitialPassword, hashPassword } from '@/lib/security/password';
import { statusActionProblem, statusAfterAction, type TenantStatusAction } from './billing';
import { ADMIN_INITIAL_PASSWORD_LENGTH } from './rules';
import { PLATFORM_ROLE_META } from './permissions';
import { SUBSCRIPTION_META } from '@/lib/constants';

export interface AuditActor {
  type: 'operator' | 'system';
  id: string | null;
  label: string;
}

export function operatorActor(admin: Pick<SuperAdmin, 'id' | 'email'>): AuditActor {
  return { type: 'operator', id: admin.id, label: admin.email };
}

export const SYSTEM_ACTOR: AuditActor = { type: 'system', id: null, label: 'النظام' };

interface AuditFields {
  vendorId?: string | null;
  targetType?: PlatformAuditEvent['target_type'];
  targetId?: string | null;
  summary: string;
  reason?: string | null;
  details?: Record<string, unknown>;
}

export async function audit(actor: AuditActor, action: PlatformAuditAction, fields: AuditFields): Promise<PlatformAuditEvent> {
  return appendAuditEvent({
    actor_type: actor.type,
    actor_id: actor.id,
    actor_label: actor.label,
    action,
    vendor_id: fields.vendorId ?? null,
    target_type: fields.targetType ?? null,
    target_id: fields.targetId ?? null,
    summary: fields.summary,
    reason: fields.reason ?? null,
    details: fields.details ?? {},
  });
}

export type ServiceResult<T> = { ok: true; value: T } | { ok: false; status: 400 | 404 | 409; error: string; field?: string };

const refuse = (status: 400 | 404 | 409, error: string, field?: string): { ok: false; status: 400 | 404 | 409; error: string; field?: string } => ({
  ok: false,
  status,
  error,
  field,
});

// ---------------- Tenant status ----------------
const STATUS_ACTION_EVENT: Record<TenantStatusAction, PlatformAuditAction> = {
  suspend: 'tenant.suspended',
  reactivate: 'tenant.reactivated',
  mark_expired: 'tenant.marked_expired',
};

export async function changeTenantStatus(
  actor: AuditActor,
  vendor: Vendor,
  action: TenantStatusAction,
  reason: string,
  now = Date.now()
): Promise<ServiceResult<Vendor>> {
  const problem = statusActionProblem(action, vendor, now);
  if (problem) return refuse(409, problem);
  const before = vendor.subscription_status;
  const after = statusAfterAction(action, vendor, now);
  const updated = await updateVendor(vendor.id, { subscription_status: after });
  if (!updated) return refuse(404, 'الشركة غير موجودة');
  await audit(actor, STATUS_ACTION_EVENT[action], {
    vendorId: vendor.id,
    targetType: 'tenant',
    targetId: vendor.id,
    summary: `${vendor.company_name}: ${SUBSCRIPTION_META[before].label} ← ${SUBSCRIPTION_META[after].label}`,
    reason,
    details: { subscription_status: { before, after } },
  });
  return { ok: true, value: updated };
}

// ---------------- Operators ----------------
export async function recordOperatorSignIn(admin: SuperAdmin): Promise<void> {
  await audit(operatorActor(admin), 'operator.signed_in', { targetType: 'operator', targetId: admin.id, summary: `دخول ${admin.email}` });
}

export async function recordOperatorPasswordChange(admin: SuperAdmin): Promise<void> {
  await audit(operatorActor(admin), 'operator.password_changed', { targetType: 'operator', targetId: admin.id, summary: `${admin.email} غيّر كلمة مروره` });
}

export async function createOperator(
  actor: AuditActor,
  input: { name: string; email: string; role: PlatformRole }
): Promise<ServiceResult<{ operator: SuperAdmin; password: string }>> {
  const password = generateInitialPassword(ADMIN_INITIAL_PASSWORD_LENGTH);
  const operator = await createSuperAdmin({ ...input, password_hash: hashPassword(password), must_change_password: true });
  if (!operator) return refuse(400, 'هذا البريد مستخدم لمشغّل آخر', 'email');
  await audit(actor, 'operator.created', {
    targetType: 'operator',
    targetId: operator.id,
    summary: `إضافة ${operator.email} (${PLATFORM_ROLE_META[operator.role].label})`,
    details: { email: operator.email, role: operator.role },
  });
  return { ok: true, value: { operator, password } };
}

/**
 * Name, role and the active flag. Nobody changes their own access, and at least one active
 * super_admin must remain after the change.
 */
export async function updateOperator(
  actor: AuditActor,
  target: SuperAdmin,
  patch: SuperAdminPatch,
  reason: string | null
): Promise<ServiceResult<SuperAdmin>> {
  const touchesAccess = patch.role !== undefined || patch.is_active !== undefined;
  if (touchesAccess && actor.id === target.id) return refuse(400, 'لا يمكنك تغيير دورك أو تعطيل حسابك بنفسك');
  const losesFullAccess = target.role === 'super_admin' && target.is_active && (patch.role === 'support' || patch.is_active === false);
  if (losesFullAccess) {
    const others = (await getSuperAdmins()).filter((a) => a.id !== target.id && a.role === 'super_admin' && a.is_active);
    if (others.length === 0) return refuse(409, 'يجب أن يبقى مدير منصة نشط واحد على الأقل');
  }
  const changed = (Object.keys(patch) as (keyof SuperAdminPatch)[]).filter((key) => patch[key] !== undefined && patch[key] !== target[key]);
  if (changed.length === 0) return { ok: true, value: target };
  const updated = await updateSuperAdmin(target.id, patch);
  if (!updated) return refuse(404, 'المشغّل غير موجود');
  const details = Object.fromEntries(changed.map((key) => [key, { before: target[key], after: updated[key] }]));
  await audit(actor, 'operator.updated', {
    targetType: 'operator',
    targetId: target.id,
    summary: `تعديل ${target.email}: ${changed.join('، ')}`,
    reason,
    details,
  });
  return { ok: true, value: updated };
}

export async function resetOperatorPassword(actor: AuditActor, target: SuperAdmin, reason: string): Promise<ServiceResult<{ operator: SuperAdmin; password: string }>> {
  if (actor.id === target.id) return refuse(400, 'غيّر كلمة مرورك من صفحة «تغيير كلمة المرور»');
  const password = generateInitialPassword(ADMIN_INITIAL_PASSWORD_LENGTH);
  const updated = await setSuperAdminPassword(target.id, hashPassword(password), true);
  if (!updated) return refuse(404, 'المشغّل غير موجود');
  await audit(actor, 'operator.password_reset', { targetType: 'operator', targetId: target.id, summary: `كلمة مرور مؤقتة جديدة لـ ${target.email}`, reason });
  return { ok: true, value: { operator: updated, password } };
}
