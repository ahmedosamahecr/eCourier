import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextRequest, NextResponse } from 'next/server';
import type { PlatformRole, SuperAdmin, Vendor } from '@/types';
import { getSuperAdminById, getVendorById } from '@/lib/repository';
import { ADMIN_SESSION_TTL_SECONDS, adminTokenSubject, createAdminToken, verifyAdminToken } from '@/lib/security/signing';
import { isSameOriginRequest } from '@/lib/http/request-guards';
import { forbidden, notFound, unauthorized } from '@/lib/http/json';
import { secureSessionCookies } from '@/lib/security/runtime.ts';
import { platformPermissionsOf, type PlatformPermission } from './permissions';

/**
 * Platform operator session (/admin): a signed token in an HttpOnly, SameSite=Strict cookie for 12
 * hours, built like the team session in src/lib/staff/session.ts under its own scope word. The token
 * names the operator only; role and active flag are read on every request. Nothing relies on
 * middleware (CVE-2025-29927 on Next 14.2.5): every route and page checks for itself.
 */
export const ADMIN_COOKIE = 'ecourier_admin';
/** Read-only support session on one tenant's dashboard (design.md §9); cleared on sign-out. */
export const SUPPORT_COOKIE = 'ecourier_support';

export const ADMIN_LOGIN_PATH = '/admin/login';
export const ADMIN_CHANGE_PASSWORD_PATH = '/admin/change-password';

export interface AdminSession {
  /** Full row, including the password hash: never pass it to the browser (use adminForClient). */
  admin: SuperAdmin;
  permissions: ReadonlySet<PlatformPermission>;
}

export interface AdminClientInfo {
  id: string;
  name: string;
  email: string;
  role: PlatformRole;
  permissions: PlatformPermission[];
}

export function adminForClient({ admin, permissions }: AdminSession): AdminClientInfo {
  return { id: admin.id, name: admin.name, email: admin.email, role: admin.role, permissions: [...permissions] };
}

export function canAdminSignIn(admin: SuperAdmin): boolean {
  return admin.is_active && Boolean(admin.password_hash);
}

async function sessionFromCookie(cookieValue: string | undefined): Promise<AdminSession | null> {
  const subject = adminTokenSubject(cookieValue);
  if (!subject) return null;
  const admin = await getSuperAdminById(subject);
  if (!admin || !canAdminSignIn(admin) || !verifyAdminToken(cookieValue, admin.id, admin.password_hash)) return null;
  return { admin, permissions: platformPermissionsOf(admin.role) };
}

export type AdminAuth = { ok: true; session: AdminSession } | { ok: false; response: NextResponse };

export interface RequireAdminOptions {
  /** Let an operator who still holds a one-time password through (the change-password route only). */
  allowPendingPassword?: boolean;
}

/**
 * For /api/admin routes. In order: same origin for state-changing methods (403), a valid session
 * (401), a changed one-time password (403), then the permission (403).
 */
export async function requireAdmin(req: NextRequest, permission?: PlatformPermission, options: RequireAdminOptions = {}): Promise<AdminAuth> {
  if (req.method !== 'GET' && req.method !== 'HEAD' && !isSameOriginRequest(req)) {
    return { ok: false, response: forbidden('طلب غير مسموح') };
  }
  const session = await sessionFromCookie(req.cookies.get(ADMIN_COOKIE)?.value);
  if (!session) return { ok: false, response: unauthorized() };
  if (session.admin.must_change_password && !options.allowPendingPassword) {
    return { ok: false, response: forbidden('غيّر كلمة المرور المؤقتة أولًا') };
  }
  if (permission && !session.permissions.has(permission)) return { ok: false, response: forbidden() };
  return { ok: true, session };
}

export type AdminTenantAuth = { ok: true; session: AdminSession; vendor: Vendor } | { ok: false; response: NextResponse };

/** requireAdmin plus the tenant a route works on; an unknown tenant answers 404. */
export async function requireAdminTenant(req: NextRequest, permission: PlatformPermission, vendorId: string): Promise<AdminTenantAuth> {
  const auth = await requireAdmin(req, permission);
  if (!auth.ok) return auth;
  const vendor = await getVendorById(vendorId);
  if (!vendor) return { ok: false, response: notFound('الشركة غير موجودة') };
  return { ok: true, session: auth.session, vendor };
}

/** For Server Components: the current session or null, one lookup per request. */
export const getAdminSession = cache(async (): Promise<AdminSession | null> => sessionFromCookie(cookies().get(ADMIN_COOKIE)?.value));

/** For /admin pages: the session, or a redirect to the login page; a one-time password is changed first. */
export async function requireAdminPage(nextPath?: string, options: RequireAdminOptions = {}): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) redirect(nextPath ? `${ADMIN_LOGIN_PATH}?next=${encodeURIComponent(nextPath)}` : ADMIN_LOGIN_PATH);
  if (session.admin.must_change_password && !options.allowPendingPassword) redirect(ADMIN_CHANGE_PASSWORD_PATH);
  return session;
}

/** Only paths inside the console may be used as a post-login destination (no open redirects). */
export function safeAdminNextPath(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !value.startsWith('/admin') || value.startsWith('//') || /[\\\r\n]/.test(value)) return '/admin';
  if (value.startsWith(ADMIN_LOGIN_PATH) || value.startsWith(ADMIN_CHANGE_PASSWORD_PATH)) return '/admin';
  return value;
}

const cookieBase = { httpOnly: true, sameSite: 'strict' as const, secure: secureSessionCookies(), path: '/' };

export function setAdminCookie(res: NextResponse, admin: SuperAdmin): void {
  res.cookies.set({ ...cookieBase, name: ADMIN_COOKIE, value: createAdminToken(admin.id, admin.password_hash ?? ''), maxAge: ADMIN_SESSION_TTL_SECONDS });
}

/** Signing out ends any support session opened from this browser as well. */
export function clearAdminCookies(res: NextResponse): void {
  res.cookies.set({ ...cookieBase, name: ADMIN_COOKIE, value: '', maxAge: 0 });
  res.cookies.set({ ...cookieBase, name: SUPPORT_COOKIE, value: '', maxAge: 0 });
}
