import { cookies } from 'next/headers';
import { unstable_noStore as noStore } from 'next/cache';
import { redirect } from 'next/navigation';
import type { NextRequest, NextResponse } from 'next/server';
import type { Applicant, PortalApplicant, Vendor } from '@/types';
import { getApplicantById, getVendorById, getVendorBySlug } from '@/lib/repository';
import { createPortalToken, PORTAL_SESSION_TTL_SECONDS, portalTokenSubject, verifyPortalToken } from '@/lib/security/signing';
import { secureSessionCookies } from '@/lib/security/runtime.ts';
import { tenantCanOperate } from '@/lib/platform/tenant-access';
import { getTenantEntitlements } from '@/lib/platform/entitlements-server';
import { portalPaths } from './paths';

/**
 * The courier portal session: a signed token in an HttpOnly cookie (30 days). Server Components read
 * it with `getPortalSession(slug)`; API routes with `readPortalApplicant(req)`. A courier only ever
 * sees the portal of the vendor that hired them, so every reader checks the vendor as well.
 */
export const PORTAL_COOKIE = 'ecourier_portal';

/** Everything the portal pages show about the signed-in courier (no hashes, no national id). */
export function toPortalApplicant({
  password_hash: _password,
  portal_password_hash: _portal,
  national_id: _nationalId,
  documents: _documents,
  ...portal
}: Applicant): PortalApplicant {
  return portal;
}

/** Can this applicant use the portal at all? Rejected files and files without an account cannot. */
export function canUsePortal(applicant: Applicant): boolean {
  return applicant.status !== 'rejected' && Boolean(applicant.portal_username && applicant.portal_password_hash);
}

/** The applicant a cookie value belongs to, when the token verifies against their current password hash. */
export async function applicantFromCookie(cookieValue: string | undefined): Promise<Applicant | null> {
  const subject = portalTokenSubject(cookieValue);
  if (!subject) return null;
  const applicant = await getApplicantById(subject);
  if (!applicant || !canUsePortal(applicant)) return null;
  if (!verifyPortalToken(cookieValue, applicant.id, applicant.portal_password_hash)) return null;
  const vendor = await getVendorById(applicant.vendor_id);
  if (!vendor || !tenantCanOperate(vendor)) return null;
  const entitlements = await getTenantEntitlements(vendor.id);
  return entitlements.has('courier_portal') ? applicant : null;
}

/** For API routes: the signed-in courier, or null (the route answers 401). */
export async function readPortalApplicant(req: NextRequest): Promise<Applicant | null> {
  return applicantFromCookie(req.cookies.get(PORTAL_COOKIE)?.value);
}

export interface PortalSession {
  vendor: Vendor;
  applicant: Applicant;
}

/**
 * For Server Components under /v/[slug]/portal: the vendor of the slug and the signed-in courier,
 * or null when there is no valid session or the courier belongs to another vendor.
 */
export async function getPortalSession(slug: string): Promise<PortalSession | null> {
  noStore();
  const vendor = await getVendorBySlug(slug);
  if (!vendor || !tenantCanOperate(vendor)) return null;
  const applicant = await applicantFromCookie(cookies().get(PORTAL_COOKIE)?.value);
  if (!applicant || applicant.vendor_id !== vendor.id) return null;
  const entitlements = await getTenantEntitlements(vendor.id);
  const publicVendor = entitlements.has('custom_branding') ? vendor : { ...vendor, logo_url: null, logo_file_id: null };
  return { vendor: publicVendor, applicant };
}

/**
 * For portal pages: the session, or a redirect to the login page. A courier still holding the
 * one-time password is sent to the change-password page first (unless the page is that one).
 */
export async function requirePortalPage(slug: string, options: { allowPendingPassword?: boolean } = {}): Promise<PortalSession> {
  const session = await getPortalSession(slug);
  if (!session) redirect(portalPaths.login(slug));
  if (session.applicant.portal_must_change_password && !options.allowPendingPassword) redirect(portalPaths.changePassword(slug));
  return session;
}

/** Writes the session cookie on a response (login, password change). */
export function setPortalCookie(res: NextResponse, applicant: Applicant): void {
  res.cookies.set({
    name: PORTAL_COOKIE,
    value: createPortalToken(applicant.id, applicant.portal_password_hash ?? ''),
    httpOnly: true,
    sameSite: 'lax',
    secure: secureSessionCookies(),
    path: '/',
    maxAge: PORTAL_SESSION_TTL_SECONDS,
  });
}

export function clearPortalCookie(res: NextResponse): void {
  res.cookies.set({ name: PORTAL_COOKIE, value: '', httpOnly: true, sameSite: 'lax', secure: secureSessionCookies(), path: '/', maxAge: 0 });
}

