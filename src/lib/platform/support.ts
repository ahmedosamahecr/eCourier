/**
 * Read-only support sessions on a tenant's own /dashboard (design.md §9, D12). The operator's
 * platform session stays as it is; a second cookie, bound to one tenant and the operator's password
 * hash, lets src/lib/staff/session.ts build a read-only StaffSession for 30 minutes.
 */
import type { NextResponse } from 'next/server';
import type { SuperAdmin, Vendor } from '@/types';
import { SUPPORT_SESSION_TTL_SECONDS, createSupportToken } from '@/lib/security/signing';
import { SUPPORT_COOKIE } from './session';
import { secureSessionCookies } from '@/lib/security/runtime.ts';
import { audit, operatorActor } from './service';

const cookieBase = { httpOnly: true, sameSite: 'strict' as const, secure: secureSessionCookies(), path: '/' };

export function setSupportCookie(res: NextResponse, admin: SuperAdmin, vendorId: string): void {
  res.cookies.set({ ...cookieBase, name: SUPPORT_COOKIE, value: createSupportToken(admin.id, vendorId, admin.password_hash ?? ''), maxAge: SUPPORT_SESSION_TTL_SECONDS });
}

export function clearSupportCookie(res: NextResponse): void {
  res.cookies.set({ ...cookieBase, name: SUPPORT_COOKIE, value: '', maxAge: 0 });
}

export async function recordSupportStart(admin: SuperAdmin, vendor: Vendor, reason: string): Promise<void> {
  await audit(operatorActor(admin), 'tenant.impersonation_started', {
    vendorId: vendor.id,
    targetType: 'tenant',
    targetId: vendor.id,
    summary: `${vendor.company_name}: بدء جلسة دعم للعرض فقط (${admin.email})`,
    reason,
  });
}

export async function recordSupportEnd(admin: SuperAdmin, vendor: Vendor): Promise<void> {
  await audit(operatorActor(admin), 'tenant.impersonation_ended', {
    vendorId: vendor.id,
    targetType: 'tenant',
    targetId: vendor.id,
    summary: `${vendor.company_name}: إنهاء جلسة الدعم (${admin.email})`,
  });
}
