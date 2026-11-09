import { NextRequest, NextResponse } from 'next/server';
import { addNote, isPortalUsernameTaken, setPortalAccount, withoutCredentials } from '@/lib/repository';
import { generateInitialPassword, hashPassword, normalizeUsername, usernameError } from '@/lib/security/password';
import { badRequest, conflict, fieldError, notFound, readJson } from '@/lib/http/json';
import { requireStaffApplicant } from '@/lib/staff/session';

/**
 * POST /api/applicants/[id]/portal-account { username } — creates the courier's portal account, or
 * resets its password when one exists (the username may change at the same time). Returns the
 * one-time password exactly once; it is never stored in clear and never shown again.
 * Giving a courier portal access is part of activating them: applicants.decide.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireStaffApplicant(req, 'applicants.decide', params.id, { entitlements: ['courier_portal'] });
  if (!auth.ok) return auth.response;
  const { applicant } = auth;
  const author = auth.session.supervisor;
  if (applicant.status === 'rejected') return conflict('لا يمكن إنشاء حساب لمتقدم مرفوض');

  const body = await readJson(req);
  const rawUsername = typeof body === 'object' && body !== null ? (body as { username?: unknown }).username : undefined;
  if (typeof rawUsername !== 'string') return badRequest('اسم المستخدم مطلوب');
  const username = normalizeUsername(rawUsername);
  const problem = usernameError(username);
  if (problem) return fieldError({ field: 'username', message: problem });
  if (await isPortalUsernameTaken(applicant.vendor_id, username, applicant.id)) {
    return fieldError({ field: 'username', message: 'اسم المستخدم مستخدم لمندوب آخر' });
  }

  const password = generateInitialPassword();
  const existed = Boolean(applicant.portal_username);
  const updated = await setPortalAccount(applicant.id, {
    portal_username: username,
    portal_password_hash: hashPassword(password),
    portal_must_change_password: true,
  });
  if (!updated) return notFound('المتقدم غير موجود');

  await addNote(
    applicant.id,
    author.is_owner ? 'vendor' : 'supervisor',
    author.id,
    author.name,
    existed ? `تمت إعادة تعيين كلمة مرور بورتال المندوب (اسم المستخدم: ${username}).` : `تم إنشاء حساب بورتال المندوب (اسم المستخدم: ${username}).`,
    false
  );

  return NextResponse.json({ applicant: withoutCredentials(updated), password, reset: existed }, { status: existed ? 200 : 201 });
}
