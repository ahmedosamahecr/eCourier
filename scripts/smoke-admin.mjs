#!/usr/bin/env node
/**
 * Platform console (/admin) smoke test against a running dev server (default http://localhost:3000).
 *
 *   PLATFORM_BOOTSTRAP_EMAIL=… PLATFORM_BOOTSTRAP_PASSWORD=… npm run dev     # one terminal
 *   PLATFORM_BOOTSTRAP_EMAIL=… PLATFORM_BOOTSTRAP_PASSWORD=… node scripts/smoke-admin.mjs
 *
 * Uses the same two variables as the server (never a hardcoded password), creates a temporary
 * support operator, and checks sign-in, roles, the tenant status route, audit events, cookie
 * isolation from the tenant dashboard, and that no response carries a password hash.
 * Exit code 1 on any failure. Covers tasks.md P1; later tasks extend it.
 */

const BASE = process.env.SMOKE_BASE_URL ?? 'http://localhost:3000';
const ROOT_EMAIL = process.env.PLATFORM_BOOTSTRAP_EMAIL;
const ROOT_PASSWORD = process.env.PLATFORM_BOOTSTRAP_PASSWORD;
const STAFF = { email: 'owner@fastdelivery.eg', password: process.env.SMOKE_STAFF_PASSWORD ?? 'demo1234' };

if (!ROOT_EMAIL || !ROOT_PASSWORD) {
  console.error('Set PLATFORM_BOOTSTRAP_EMAIL and PLATFORM_BOOTSTRAP_PASSWORD (the same values the server runs with).');
  process.exit(2);
}

let failures = 0;
let checks = 0;
const ok = (cond, label, extra = '') => {
  checks += 1;
  if (cond) console.log(`  ok    ${label}`);
  else {
    failures += 1;
    console.log(`  FAIL  ${label}${extra ? ` (${extra})` : ''}`);
  }
};

async function request(method, path, { cookie, body, origin = BASE } = {}) {
  const headers = { Origin: origin };
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* HTML or empty */
  }
  return { status: res.status, json, text, setCookie: res.headers.get('set-cookie') ?? '', location: res.headers.get('location') ?? '' };
}

const cookieFrom = (setCookie, name) => {
  const match = new RegExp(`${name}=([^;]*)`).exec(setCookie);
  return match && match[1] ? `${name}=${match[1]}` : null;
};
const hasSecret = (text) => /password_hash|scrypt\$/.test(text);
const randomPassword = () => `Smoke-${Math.random().toString(36).slice(2, 10)}-${Date.now() % 100000}`;

async function adminLogin(email, password) {
  const res = await request('POST', '/api/admin/login', { body: { email, password } });
  return { ...res, cookie: cookieFrom(res.setCookie, 'ecourier_admin') };
}

async function main() {
  console.log(`admin smoke against ${BASE}`);

  console.log('\nanonymous');
  const loginPage = await request('GET', '/admin/login');
  ok(loginPage.status === 200 && !loginPage.text.includes('لم يُعَدّ حساب المشغّل الأول'), 'login page renders, bootstrap configured');
  const consolePage = await request('GET', '/admin');
  ok([302, 307, 308].includes(consolePage.status) && consolePage.location.includes('/admin/login'), '/admin redirects to the login page', `${consolePage.status} ${consolePage.location}`);
  for (const [method, path] of [['GET', '/api/admin/operators'], ['GET', '/api/admin/audit'], ['POST', '/api/admin/tenants/v-003/status'], ['POST', '/api/admin/password']]) {
    const res = await request(method, path, { body: method === 'POST' ? {} : undefined });
    ok(res.status === 401, `${method} ${path} → 401 without session`, String(res.status));
  }
  const crossSite = await request('POST', '/api/admin/login', { body: { email: ROOT_EMAIL, password: ROOT_PASSWORD }, origin: 'https://evil.example' });
  ok(crossSite.status === 403, 'cross-site login refused', String(crossSite.status));
  const wrong = await request('POST', '/api/admin/login', { body: { email: ROOT_EMAIL, password: 'definitely-wrong-1' } });
  const unknown = await request('POST', '/api/admin/login', { body: { email: 'nobody@ecourier.test', password: ROOT_PASSWORD } });
  ok(wrong.status === 401 && unknown.status === 401 && wrong.text === unknown.text, 'wrong password and unknown email answer alike');

  console.log('\nsuper_admin (bootstrap)');
  const root = await adminLogin(ROOT_EMAIL, ROOT_PASSWORD);
  ok(root.status === 200 && root.cookie && root.json?.must_change_password === false, 'bootstrap operator signs in', `${root.status} ${root.text.slice(0, 80)}`);
  ok(/SameSite=Strict/i.test(root.setCookie) && /HttpOnly/i.test(root.setCookie), 'operator cookie is HttpOnly and SameSite=Strict');
  const list = await request('GET', '/api/admin/operators', { cookie: root.cookie });
  const rootRow = list.json?.operators?.find((o) => o.email === ROOT_EMAIL.toLowerCase());
  ok(list.status === 200 && rootRow?.role === 'super_admin', 'operators list includes the bootstrap super_admin');
  ok(!hasSecret(list.text), 'operators list carries no hash');
  const consoleHtml = await request('GET', '/admin', { cookie: root.cookie });
  ok(consoleHtml.status === 200 && consoleHtml.text.includes('إعادة تفعيل') && !hasSecret(consoleHtml.text), 'console renders with status actions for super_admin');

  console.log('\noperators');
  const noRole = await request('POST', '/api/admin/operators', { cookie: root.cookie, body: { name: 'دعم تجريبي', email: 'smoke-support@ecourier.test' } });
  ok(noRole.status === 400 && noRole.json?.field === 'role', 'role is required', String(noRole.status));
  const created = await request('POST', '/api/admin/operators', { cookie: root.cookie, body: { name: 'دعم تجريبي', email: 'smoke-support@ecourier.test', role: 'support' } });
  const createdOk = created.status === 201 && typeof created.json?.initial_password === 'string';
  const existed = created.status === 400 && created.json?.field === 'email';
  ok(createdOk || existed, 'creates a support operator with a one-time password (or it exists from a previous run)', `${created.status} ${created.text.slice(0, 80)}`);
  ok(!hasSecret(created.text), 'creation response carries no hash');
  const dupe = await request('POST', '/api/admin/operators', { cookie: root.cookie, body: { name: 'دعم مكرر', email: 'SMOKE-SUPPORT@ecourier.test', role: 'support' } });
  ok(dupe.status === 400 && dupe.json?.field === 'email', 'duplicate email (case-insensitive) refused', String(dupe.status));

  const listed = await request('GET', '/api/admin/operators', { cookie: root.cookie });
  const supportRow = listed.json?.operators?.find((o) => o.email === 'smoke-support@ecourier.test');
  let initialPassword = created.json?.initial_password;
  if (!createdOk && supportRow) {
    // A previous run left it: reactivate it and issue a fresh one-time password.
    await request('PATCH', `/api/admin/operators/${supportRow.id}`, { cookie: root.cookie, body: { is_active: true, reason: 'إعادة تشغيل الاختبار الدخاني' } });
    const reset = await request('POST', `/api/admin/operators/${supportRow.id}/password`, { cookie: root.cookie, body: { reason: 'إعادة تشغيل الاختبار الدخاني' } });
    initialPassword = reset.json?.initial_password;
  }
  const selfDeactivate = await request('PATCH', `/api/admin/operators/${rootRow?.id}`, { cookie: root.cookie, body: { is_active: false, reason: 'اختبار منع الإقفال الذاتي' } });
  ok(selfDeactivate.status === 400, 'nobody deactivates themselves', String(selfDeactivate.status));
  const selfDemote = await request('PATCH', `/api/admin/operators/${rootRow?.id}`, { cookie: root.cookie, body: { role: 'support', reason: 'اختبار منع الإقفال الذاتي' } });
  ok(selfDemote.status === 400, 'nobody demotes themselves', String(selfDemote.status));
  const noReason = await request('PATCH', `/api/admin/operators/${supportRow?.id}`, { cookie: root.cookie, body: { role: 'super_admin' } });
  ok(noReason.status === 400 && noReason.json?.field === 'reason', 'role change needs a reason', String(noReason.status));

  console.log('\nsupport operator');
  const support = await adminLogin('smoke-support@ecourier.test', initialPassword);
  ok(support.status === 200 && support.json?.must_change_password === true, 'support signs in with the one-time password and must change it', `${support.status}`);
  const pendingBlocked = await request('GET', '/api/admin/audit', { cookie: support.cookie });
  ok(pendingBlocked.status === 403, 'API blocked until the one-time password is changed', String(pendingBlocked.status));
  const weak = await request('POST', '/api/admin/password', { cookie: support.cookie, body: { current_password: initialPassword, new_password: 'short1' } });
  ok(weak.status === 400 && weak.json?.field === 'new_password', 'weak new password refused (12+ with letters and digits)', String(weak.status));
  const newPassword = randomPassword();
  const changed = await request('POST', '/api/admin/password', { cookie: support.cookie, body: { current_password: initialPassword, new_password: newPassword } });
  const supportCookie = cookieFrom(changed.setCookie, 'ecourier_admin');
  ok(changed.status === 200 && supportCookie, 'support changes the password', `${changed.status} ${changed.text.slice(0, 80)}`);
  const oldDead = await request('GET', '/api/admin/audit', { cookie: support.cookie });
  ok(oldDead.status === 401, 'the old token dies after the password change', String(oldDead.status));
  const audit = await request('GET', '/api/admin/audit', { cookie: supportCookie });
  ok(audit.status === 200 && Array.isArray(audit.json?.events), 'support reads the audit log (platform.view)');
  for (const [method, path, body] of [
    ['GET', '/api/admin/operators'],
    ['POST', '/api/admin/operators', { name: 'ممنوع', email: 'no@ecourier.test', role: 'support' }],
    ['POST', '/api/admin/tenants/v-003/status', { action: 'suspend', reason: 'محاولة من الدعم' }],
  ]) {
    const res = await request(method, path, { cookie: supportCookie, body });
    ok(res.status === 403, `support: ${method} ${path} → 403`, String(res.status));
  }
  const settingsAsSupport = await request('GET', '/admin/settings', { cookie: supportCookie });
  ok(settingsAsSupport.status === 200 && settingsAsSupport.text.includes('ليس لديك صلاحية'), 'support sees the forbidden page on /admin/settings');
  const consoleAsSupport = await request('GET', '/admin', { cookie: supportCookie });
  ok(consoleAsSupport.status === 200 && consoleAsSupport.text.includes('للعرض فقط'), 'support sees the console read-only');

  console.log('\ntenant status');
  const noReasonStatus = await request('POST', '/api/admin/tenants/v-003/status', { cookie: root.cookie, body: { action: 'suspend' } });
  ok(noReasonStatus.status === 400 && noReasonStatus.json?.field === 'reason', 'status change needs a reason', String(noReasonStatus.status));
  const badAction = await request('POST', '/api/admin/tenants/v-003/status', { cookie: root.cookie, body: { action: 'activate', reason: 'إجراء غير معروف' } });
  ok(badAction.status === 400, 'unknown action refused', String(badAction.status));
  const unknownTenant = await request('POST', '/api/admin/tenants/v-999/status', { cookie: root.cookie, body: { action: 'suspend', reason: 'شركة غير موجودة' } });
  ok(unknownTenant.status === 404, 'unknown tenant → 404', String(unknownTenant.status));
  const suspended = await request('POST', '/api/admin/tenants/v-003/status', { cookie: root.cookie, body: { action: 'suspend', reason: 'اختبار دخاني: إيقاف' } });
  ok(suspended.status === 200 && suspended.json?.vendor?.subscription_status === 'suspended', 'super_admin suspends a tenant', `${suspended.status} ${suspended.text.slice(0, 80)}`);
  const again = await request('POST', '/api/admin/tenants/v-003/status', { cookie: root.cookie, body: { action: 'suspend', reason: 'اختبار دخاني: تكرار' } });
  ok(again.status === 409, 'suspending a suspended tenant → 409', String(again.status));
  const reactivated = await request('POST', '/api/admin/tenants/v-003/status', { cookie: root.cookie, body: { action: 'reactivate', reason: 'اختبار دخاني: إعادة' } });
  ok(reactivated.status === 200 && reactivated.json?.vendor?.subscription_status === 'expired', 'reactivation derives the status from the dates (expired)', `${reactivated.status} ${reactivated.json?.vendor?.subscription_status}`);
  const notStale = await request('POST', '/api/admin/tenants/v-001/status', { cookie: root.cookie, body: { action: 'mark_expired', reason: 'اختبار دخاني: ليس منتهيًا' } });
  ok(notStale.status === 409, 'mark_expired refused while the trial is running', String(notStale.status));
  const events = await request('GET', '/api/admin/audit?vendorId=v-003&action=tenant.suspended&action=tenant.reactivated&limit=10', { cookie: root.cookie });
  const kinds = new Set((events.json?.events ?? []).map((e) => e.action));
  ok(kinds.has('tenant.suspended') && kinds.has('tenant.reactivated'), 'suspension and reactivation are in the audit log');
  ok((events.json?.events ?? []).every((e) => e.reason && e.actor_label === ROOT_EMAIL.toLowerCase()), 'events carry the reason and the operator');

  console.log('\nisolation from the tenant dashboard');
  const staffLogin = await request('POST', '/api/staff/login', { body: STAFF });
  const staffCookie = cookieFrom(staffLogin.setCookie, 'ecourier_staff');
  ok(staffLogin.status === 200 && staffCookie, 'tenant owner signs in to /dashboard');
  const staffOnAdmin = await request('GET', '/api/admin/operators', { cookie: staffCookie });
  ok(staffOnAdmin.status === 401, 'a staff cookie does not open /api/admin', String(staffOnAdmin.status));
  const adminOnStaff = await request('GET', '/api/supervisors', { cookie: root.cookie });
  ok(adminOnStaff.status === 401, 'an operator cookie does not open dashboard routes', String(adminOnStaff.status));
  const vendorRoute = await request('PATCH', '/api/vendors/v-002', { cookie: `${staffCookie}; ${root.cookie}`, body: { subscription_status: 'active' } });
  ok(vendorRoute.status === 404 || vendorRoute.status === 400, 'the tenant route still cannot change a subscription status', String(vendorRoute.status));

  console.log('\ndeactivation and sign-out');
  const deactivated = await request('PATCH', `/api/admin/operators/${supportRow?.id}`, { cookie: root.cookie, body: { is_active: false, reason: 'نهاية الاختبار الدخاني' } });
  ok(deactivated.status === 200 && deactivated.json?.is_active === false, 'super_admin deactivates the support operator');
  const deadSession = await request('GET', '/api/admin/audit', { cookie: supportCookie });
  ok(deadSession.status === 401, "the deactivated operator's session stops at once", String(deadSession.status));
  const deadLogin = await request('POST', '/api/admin/login', { body: { email: 'smoke-support@ecourier.test', password: newPassword } });
  ok(deadLogin.status === 401 && deadLogin.text === wrong.text, 'a deactivated operator gets the wrong-password answer');
  const operatorEvents = await request('GET', '/api/admin/audit?action=operator.created&action=operator.updated&action=operator.password_changed', { cookie: root.cookie });
  ok((operatorEvents.json?.events ?? []).length >= 2 && !hasSecret(operatorEvents.text), 'operator changes are audited without secrets');
  const logout = await request('POST', '/api/admin/logout', { cookie: root.cookie });
  ok(logout.status === 200 && /ecourier_admin=;/.test(logout.setCookie) && /ecourier_support=;/.test(logout.setCookie), 'sign-out clears the operator and support cookies');

  console.log(`\n${checks - failures}/${checks} checks passed`);
  process.exit(failures ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
