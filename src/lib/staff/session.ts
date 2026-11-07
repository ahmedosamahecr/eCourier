import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextRequest, NextResponse } from 'next/server';
import type { Permission } from './permissions';
import { permissionsOf } from './permissions';
import type { Applicant, Supervisor, Vendor } from '@/types';
import { getApplicantById, getSupervisorById, getVendorById } from '@/lib/repository';
import { STAFF_SESSION_TTL_SECONDS, createStaffToken, staffTokenSubject, verifyStaffToken } from '@/lib/security/signing';
import { isSameOriginRequest } from '@/lib/http/request-guards';
import { forbidden, notFound, unauthorized } from '@/lib/http/json';

/**
 * The team (dashboard) session: a signed token in an HttpOnly cookie, mirror of the courier portal
 * session in src/lib/portal/session.ts. Route handlers call `requireStaff(req, permission)`; Server
 * Components under /dashboard call `requireStaffPage()`.
 *
 * The token only names the supervisor. Vendor, role and the active flag are loaded from the
 * repository on every request, so deactivating or demoting someone takes effect on their very next
 * request. Nothing here relies on middleware (CVE-2025-29927 on Next 14.2.5): every handler and
 * page performs its own check.
 */
export const STAFF_COOKIE = 'ecourier_staff';

export const STAFF_LOGIN_PATH = '/dashboard/login';
export const STAFF_CHANGE_PASSWORD_PATH = '/dashboard/change-password';

export interface StaffSession {
  /** Full row, including the password hash: never pass it to the browser (use `staffForClient`). */
  supervisor: Supervisor;
  vendor: Vendor;
  permissions: ReadonlySet<Permission>;
}

/** What client components receive about the signed-in member. Serializable (array, not Set). */
export interface StaffClientInfo {
  id: string;
  name: string;
  role: Supervisor['role'];
  is_owner: boolean;
  permissions: Permission[];
}

export function staffForClient({ supervisor, permissions }: StaffSession): StaffClientInfo {
  return { id: supervisor.id, name: supervisor.name, role: supervisor.role, is_owner: supervisor.is_owner, permissions: [...permissions] };
}

/** Can this member sign in at all right now? */
export function canSignIn(supervisor: Supervisor): boolean {
  return supervisor.is_active && Boolean(supervisor.password_hash);
}

/** The supervisor a cookie value belongs to, when the token verifies against their current password hash. */
export async function supervisorFromCookie(cookieValue: string | undefined): Promise<Supervisor | null> {
  const subject = staffTokenSubject(cookieValue);
  if (!subject) return null;
  const supervisor = await getSupervisorById(subject);
  if (!supervisor || !canSignIn(supervisor)) return null;
  return verifyStaffToken(cookieValue, supervisor.id, supervisor.password_hash) ? supervisor : null;
}

async function sessionFromCookie(cookieValue: string | undefined): Promise<StaffSession | null> {
  const supervisor = await supervisorFromCookie(cookieValue);
  if (!supervisor) return null;
  const vendor = await getVendorById(supervisor.vendor_id);
  if (!vendor) return null;
  return { supervisor, vendor, permissions: permissionsOf(supervisor.role) };
}

export type StaffAuth = { ok: true; session: StaffSession } | { ok: false; response: NextResponse };

export interface RequireStaffOptions {
  /** Let a member who still holds a one-time password through (only the change-password route). */
  allowPendingPassword?: boolean;
}

/**
 * For route handlers. Checks, in order: same origin for state-changing methods (403, the session is
 * a cookie so cross-site posts must be refused), a valid session (401), a changed first password
 * (403), then the permission (403). Returns the session or the response to send back.
 */
export async function requireStaff(req: NextRequest, permission?: Permission, options: RequireStaffOptions = {}): Promise<StaffAuth> {
  if (req.method !== 'GET' && req.method !== 'HEAD' && !isSameOriginRequest(req)) {
    return { ok: false, response: forbidden('طلب غير مسموح') };
  }
  const session = await sessionFromCookie(req.cookies.get(STAFF_COOKIE)?.value);
  if (!session) return { ok: false, response: unauthorized() };
  if (session.supervisor.must_change_password && !options.allowPendingPassword) {
    return { ok: false, response: forbidden('غيّر كلمة المرور المؤقتة أولًا') };
  }
  if (permission && !session.permissions.has(permission)) return { ok: false, response: forbidden() };
  return { ok: true, session };
}

export type StaffApplicantAuth = { ok: true; session: StaffSession; applicant: Applicant } | { ok: false; response: NextResponse };

/**
 * `requireStaff` plus the applicant a route works on, in the caller's own company. Applicants of
 * other companies answer 404, exactly like ids that do not exist.
 */
export async function requireStaffApplicant(req: NextRequest, permission: Permission, applicantId: string): Promise<StaffApplicantAuth> {
  const auth = await requireStaff(req, permission);
  if (!auth.ok) return auth;
  const applicant = await getApplicantById(applicantId);
  if (!applicant || applicant.vendor_id !== auth.session.vendor.id) return { ok: false, response: notFound('المتقدم غير موجود') };
  return { ok: true, session: auth.session, applicant };
}

/**
 * For Server Components: the current session or null. Cached per request, so the layout and the
 * page of one render share a single lookup.
 */
export const getStaffSession = cache(async (): Promise<StaffSession | null> => sessionFromCookie(cookies().get(STAFF_COOKIE)?.value));

/**
 * For pages under /dashboard: the session, or a redirect to the login page (with the page to return
 * to). A member still holding the one-time password is sent to change it first.
 */
export async function requireStaffPage(nextPath?: string, options: RequireStaffOptions = {}): Promise<StaffSession> {
  const session = await getStaffSession();
  if (!session) redirect(nextPath ? `${STAFF_LOGIN_PATH}?next=${encodeURIComponent(nextPath)}` : STAFF_LOGIN_PATH);
  if (session.supervisor.must_change_password && !options.allowPendingPassword) redirect(STAFF_CHANGE_PASSWORD_PATH);
  return session;
}

/** Only paths inside the dashboard may be used as a post-login destination (no open redirects). */
export function safeNextPath(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !value.startsWith('/dashboard') || value.startsWith('//') || /[\\\r\n]/.test(value)) return '/dashboard';
  if (value.startsWith(STAFF_LOGIN_PATH) || value.startsWith(STAFF_CHANGE_PASSWORD_PATH)) return '/dashboard';
  return value;
}

/** Writes the session cookie on a response (login, password change). */
export function setStaffCookie(res: NextResponse, supervisor: Supervisor): void {
  res.cookies.set({
    name: STAFF_COOKIE,
    value: createStaffToken(supervisor.id, supervisor.password_hash ?? ''),
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: STAFF_SESSION_TTL_SECONDS,
  });
}

export function clearStaffCookie(res: NextResponse): void {
  res.cookies.set({ name: STAFF_COOKIE, value: '', httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 0 });
}
