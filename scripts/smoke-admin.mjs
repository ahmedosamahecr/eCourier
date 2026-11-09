#!/usr/bin/env node
/**
 * Platform console (/admin) smoke test against a running dev server (default http://localhost:3000).
 *
 *   npm run dev                        # one terminal
 *   node scripts/smoke-admin.mjs       # another
 *
 * Reads PLATFORM_BOOTSTRAP_EMAIL / PLATFORM_BOOTSTRAP_PASSWORD from .env the way `next dev` does
 * (variables already set in the shell win, as they do for the server). Never prints them.
 *
 * Creates a temporary support operator and two tenants through the onboarding API, then checks
 * sign-in, roles, tenant status, provisioning, subscriptions, payments (integer piasters),
 * entitlement overrides, profile and slug edits, bulk actions, plans and coupons, staff emergency
 * actions, the read-only support session, audit events, cookie isolation from the tenant
 * dashboard, and that no response carries a password hash. Exit code 1 on any failure.
 * Supabase runs leave fake smoke rows behind; take a backup and restore/clean trial data afterward.
 */

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
try {
  require('@next/env').loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
} catch {
  // @next/env ships with next; without it the variables must come from the shell.
}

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
const piastersText = (value) => {
  const amount = Math.abs(Math.trunc(value));
  const pounds = Math.floor(amount / 100).toLocaleString('en-US');
  const rest = amount % 100;
  return `${value < 0 ? '-' : ''}${pounds}${rest ? `.${String(rest).padStart(2, '0')}` : ''} ج.م`;
};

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
  ok(
    consoleHtml.status === 200 && consoleHtml.text.includes('تحتاج انتباهك') && consoleHtml.text.includes('href="/admin/tenants/new"') && !hasSecret(consoleHtml.text),
    'overview renders the attention queue and the new-company action for super_admin'
  );
  // Demo data: the v-001 trial ends in 5 days and the v-002 period in 4.
  ok(consoleHtml.text.includes('التجربة تنتهي قريبًا') && consoleHtml.text.includes('الاشتراك يقترب من التجديد'), 'the attention queue lists the ending trial and the ending period');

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
  ok(consoleAsSupport.status === 200 && consoleAsSupport.text.includes('للعرض فقط') && !consoleAsSupport.text.includes('href="/admin/tenants/new"'), 'support sees the overview read-only, without the new-company action');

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

  console.log('\nconsole pages');
  for (const path of ['/admin/tenants', '/admin/tenants/new', '/admin/tenants/v-001', '/admin/tenants/v-001/entitlements', '/admin/plans', '/admin/coupons', '/admin/billing', '/admin/staff', '/admin/activity', '/admin/website', '/admin/website/leads']) {
    const page = await request('GET', path, { cookie: root.cookie });
    ok(page.status === 200 && !hasSecret(page.text) && !/Application error|Unhandled Runtime Error/.test(page.text), `${path} renders for super_admin`, String(page.status));
  }
  const wizardAsSupport = await request('GET', '/admin/tenants/new', { cookie: supportCookie });
  ok(wizardAsSupport.status === 200 && wizardAsSupport.text.includes('ليس لديك صلاحية'), 'support sees the forbidden page on the onboarding wizard');

  console.log('\nslug check');
  const run = Date.now().toString(36);
  const slugCheck = (slug, cookie = root.cookie) => request('GET', `/api/admin/tenants/slug-check?slug=${encodeURIComponent(slug)}`, { cookie });
  const takenSlug = await slugCheck('fast-delivery');
  ok(takenSlug.json?.available === false && Boolean(takenSlug.json?.problem), 'a slug in use is reported taken');
  const reservedSlug = await slugCheck('admin');
  ok(reservedSlug.json?.available === false && reservedSlug.json?.problem === 'هذا الرابط محجوز للمنصة', 'platform paths are reserved');
  const freeSlug = await slugCheck(`smoke-${run}`);
  ok(freeSlug.json?.available === true, 'a new slug is available');
  const slugAsSupport = await slugCheck(`smoke-${run}`, supportCookie);
  ok(slugAsSupport.status === 403, 'support cannot use the slug check (tenants.manage)', String(slugAsSupport.status));

  console.log('\nprovisioning (onboarding wizard API)');
  const tenantBody = (suffix, extra = {}) => ({
    company_name: `شركة الاختبار ${suffix}`,
    slug: `smoke-${run}-${suffix}`,
    email: `ops-${run}-${suffix}@smoke.test`,
    phone: '01012345678',
    owner_name: 'مالك الاختبار',
    owner_email: `owner-${run}-${suffix}@smoke.test`,
    owner_phone: '',
    plan_id: 'pl-growth',
    interval: 'monthly',
    start: 'trial',
    trial_days: 14,
    coupon_code: null,
    theme_color: '#2563EB',
    overrides: {},
    overrides_reason: null,
    ...extra,
  });
  const provision = (body, cookie = root.cookie) => request('POST', '/api/admin/tenants', { cookie, body });
  const badOwner = await provision(tenantBody('a', { owner_email: 'not-an-email' }));
  ok(badOwner.status === 400 && badOwner.json?.field === 'owner_email', 'a bad owner email is refused before any write', String(badOwner.status));
  const usedSlug = await provision(tenantBody('a', { slug: 'fast-delivery' }));
  ok(usedSlug.status === 400 && usedSlug.json?.field === 'slug', 'a slug in use is refused', String(usedSlug.status));
  const overrideNoReason = await provision(tenantBody('a', { overrides: { payroll_export: false } }));
  ok(overrideNoReason.status === 400 && overrideNoReason.json?.field === 'overrides_reason', 'deviating from the plan needs a reason', String(overrideNoReason.status));
  const badCoupon = await provision(tenantBody('a', { coupon_code: 'ANNUAL500' }));
  ok(badCoupon.status === 400 && badCoupon.json?.field === 'coupon_code', 'an annual-only coupon is refused on a monthly plan', String(badCoupon.status));
  const provisionAsSupport = await provision(tenantBody('a'), supportCookie);
  ok(provisionAsSupport.status === 403, 'support cannot provision tenants', String(provisionAsSupport.status));
  const createdA = await provision(tenantBody('a', { interval: 'annual', coupon_code: 'annual500', overrides: { max_active_couriers: 150 }, overrides_reason: 'اتفاق خاص للاختبار الدخاني' }));
  const tenantA = createdA.json?.vendor;
  const ownerA = createdA.json?.owner;
  ok(createdA.status === 201 && tenantA?.subscription_status === 'trial' && typeof createdA.json?.initial_password === 'string', 'super_admin provisions a trial tenant with a coupon and an override', `${createdA.status} ${createdA.text.slice(0, 120)}`);
  ok(!hasSecret(createdA.text) && ownerA?.is_owner === true && ownerA?.role === 'supervisor_full', 'the owner is a supervisor_full owner, returned without a hash');
  const ownerLogin = await request('POST', '/api/staff/login', { body: { email: ownerA?.email, password: createdA.json?.initial_password } });
  ok(ownerLogin.status === 200 && ownerLogin.json?.must_change_password === true, 'the new owner signs in with the one-time password and must change it', String(ownerLogin.status));
  const ownerPassword = `Owner-${run}-2026x`;
  const ownerChanged = await request('POST', '/api/staff/password', { cookie: cookieFrom(ownerLogin.setCookie, 'ecourier_staff'), body: { current_password: createdA.json?.initial_password, new_password: ownerPassword } });
  const ownerCookie = cookieFrom(ownerChanged.setCookie, 'ecourier_staff');
  const ownerTeam = await request('GET', '/api/supervisors', { cookie: ownerCookie });
  ok(ownerChanged.status === 200 && ownerTeam.status === 200, 'the owner chooses a password and then manages their own team', `${ownerChanged.status} ${ownerTeam.status}`);

  // Platform suspension closes every tenant surface immediately; reactivation restores the same signed session.
  const suspendedA = await request('POST', `/api/admin/tenants/${tenantA?.id}/status`, { cookie: root.cookie, body: { action: 'suspend', reason: 'اختبار دخاني: ربط إيقاف الشركة' } });
  const blockedDashboard = await request('GET', '/api/projects', { cookie: ownerCookie });
  const blockedLanding = await request('GET', `/v/${tenantA?.slug}`);
  const blockedLogin = await request('POST', '/api/staff/login', { body: { email: ownerA?.email, password: ownerPassword } });
  ok(suspendedA.status === 200 && blockedDashboard.status === 401 && blockedLogin.status === 403 && !blockedLanding.text.includes(tenantA?.company_name ?? '__missing__'), 'suspension closes dashboard login, open sessions and the public tenant page');
  const reactivatedA = await request('POST', `/api/admin/tenants/${tenantA?.id}/status`, { cookie: root.cookie, body: { action: 'reactivate', reason: 'اختبار دخاني: إعادة الشركة' } });
  const restoredDashboard = await request('GET', '/api/projects', { cookie: ownerCookie });
  ok(reactivatedA.status === 200 && restoredDashboard.status === 200, 'reactivation restores the existing tenant session');
  const dupeEmail = await provision(tenantBody('d', { email: `ops-${run}-a@smoke.test` }));
  ok(dupeEmail.status === 400 && dupeEmail.json?.field === 'email', 'a company email in use is refused', String(dupeEmail.status));
  const dupeOwner = await provision(tenantBody('d', { owner_email: ownerA?.email }));
  ok(dupeOwner.status === 400 && dupeOwner.json?.field === 'owner_email', 'an owner email in use is refused', String(dupeOwner.status));
  ok((await slugCheck(`smoke-${run}-d`)).json?.available === true, 'refused requests leave no partial tenant (their slug stays free)');
  const detailA = await request('GET', `/admin/tenants/${tenantA?.id}`, { cookie: root.cookie });
  ok(detailA.status === 200 && detailA.text.includes('9,490'), 'the subscription price is locked after the coupon (9,990 − 500 EGP)');
  const entitlementsOf = async (id) => (await request('GET', `/api/admin/tenants/${id}/entitlements`, { cookie: root.cookie })).json?.entitlements ?? [];
  const couriersA = (await entitlementsOf(tenantA?.id)).find((e) => e.key === 'max_active_couriers');
  ok(couriersA?.value === 150 && couriersA?.source === 'override' && couriersA?.plan_value === 100, 'the override applies over the plan value');
  const createdB = await provision(tenantBody('b', { start: 'paid', trial_days: undefined }));
  const tenantB = createdB.json?.vendor;
  ok(createdB.status === 201 && tenantB?.subscription_status === 'active' && Boolean(tenantB?.subscription_ends_at), 'a paid start is active with a period end', `${createdB.status} ${createdB.text.slice(0, 120)}`);
  const provisionEvents = await request('GET', `/api/admin/audit?vendorId=${tenantA?.id}&limit=20`, { cookie: root.cookie });
  const provisionKinds = new Set((provisionEvents.json?.events ?? []).map((e) => e.action));
  ok(['tenant.created', 'coupon.redeemed', 'tenant.entitlement_set'].every((k) => provisionKinds.has(k)), 'provisioning is audited (tenant, coupon, override)');

  console.log('\nsubscription actions');
  const subscription = (id, body, cookie = root.cookie) => request('POST', `/api/admin/tenants/${id}/subscription`, { cookie, body });
  const extendNoReason = await subscription(tenantA?.id, { action: 'extend_trial', days: 7 });
  ok(extendNoReason.status === 400 && extendNoReason.json?.field === 'reason', 'subscription changes need a reason');
  const extended = await subscription(tenantA?.id, { action: 'extend_trial', days: 7, reason: 'اختبار دخاني: تمديد' });
  const addedDays = extended.json?.vendor ? Math.round((Date.parse(extended.json.vendor.trial_ends_at) - Date.parse(tenantA.trial_ends_at)) / 86_400_000) : null;
  ok(extended.status === 200 && addedDays === 7, 'extending the trial adds the days to its end', `${extended.status} ${addedDays}`);
  const tooLong = await subscription(tenantA?.id, { action: 'extend_trial', days: 91, reason: 'اختبار دخاني: أكثر من المسموح' });
  ok(tooLong.status === 400, 'more than 90 days is refused', String(tooLong.status));
  const extendAsSupport = await subscription(tenantA?.id, { action: 'extend_trial', days: 7, reason: 'محاولة من الدعم' }, supportCookie);
  ok(extendAsSupport.status === 403, 'support cannot change subscriptions', String(extendAsSupport.status));
  const converted = await subscription(tenantA?.id, { action: 'end_trial', convert: true, reason: 'اختبار دخاني: تحويل لمدفوع' });
  ok(converted.status === 200 && converted.json?.vendor?.subscription_status === 'active', 'ending the trial with convert starts the paid period');
  const endsOn = new Date(Date.now() + 45 * 86_400_000).toISOString().slice(0, 10);
  const adjusted = await subscription(tenantA?.id, { action: 'adjust_period', ends_on: endsOn, reason: 'اختبار دخاني: تعديل الفترة' });
  ok(adjusted.status === 200 && String(adjusted.json?.vendor?.subscription_ends_at).startsWith(endsOn), 'the period end can be set to a chosen date', `${adjusted.status} ${adjusted.json?.vendor?.subscription_ends_at}`);
  const changedPlan = await subscription(tenantA?.id, { action: 'change_plan', plan_id: 'pl-pro', interval: 'monthly', reason: 'اختبار دخاني: ترقية' });
  ok(changedPlan.status === 200 && changedPlan.json?.subscription?.plan_id === 'pl-pro' && changedPlan.json?.subscription?.price_piasters === 199_900, 'a plan change prices at the new list price', `${changedPlan.status} ${changedPlan.text.slice(0, 120)}`);

  console.log('\npayments');
  const today = new Date().toISOString().slice(0, 10);
  const pay = (body, cookie = root.cookie) => request('POST', `/api/admin/tenants/${tenantA?.id}/payments`, { cookie, body });
  const fractional = await pay({ kind: 'payment', amount_piasters: 1999.5, payment_method: 'instapay', paid_on: today });
  ok(fractional.status === 400 && fractional.json?.field === 'amount_piasters', 'fractional piasters are refused');
  const future = await pay({ kind: 'payment', amount_piasters: 199_900, payment_method: 'instapay', paid_on: '2999-01-01' });
  ok(future.status === 400 && future.json?.field === 'paid_on', 'a future payment date is refused');
  const failureNoNote = await pay({ kind: 'failure', amount_piasters: 199_900, payment_method: 'vodafone_cash', paid_on: today });
  ok(failureNoNote.status === 400 && failureNoNote.json?.field === 'note', 'a failed payment needs a reason');
  const paid = await pay({ kind: 'payment', amount_piasters: 199_900, payment_method: 'instapay', paid_on: today, reference: `SMOKE-${run}` });
  ok(paid.status === 201 && Number.isInteger(paid.json?.payment?.amount_piasters) && paid.json?.payment?.amount_piasters === 199_900, 'a payment is recorded in integer piasters', `${paid.status} ${paid.text.slice(0, 120)}`);
  const payAsSupport = await pay({ kind: 'payment', amount_piasters: 100, payment_method: 'cash', paid_on: today }, supportCookie);
  ok(payAsSupport.status === 403, 'support cannot record payments', String(payAsSupport.status));
  const history = await request('GET', `/api/admin/tenants/${tenantA?.id}/payments`, { cookie: supportCookie });
  ok(history.status === 200 && (history.json?.payments ?? []).some((p) => p.reference === `SMOKE-${run}`), 'support reads the payment history');
  const createdP = await provision(tenantBody('p'));
  const paidTrial = await request('POST', `/api/admin/tenants/${createdP.json?.vendor?.id}/payments`, { cookie: root.cookie, body: { kind: 'payment', amount_piasters: 99_900, payment_method: 'cash', paid_on: today } });
  const activeList = await request('GET', `/admin/tenants?status=active&q=smoke-${run}-p`, { cookie: root.cookie });
  // The row's email is one text node; "/v/{slug}" renders as two, and the search box echoes the slug.
  ok(createdP.status === 201 && paidTrial.status === 201 && activeList.text.includes(`ops-${run}-p@smoke.test`), 'a payment on a trialing tenant makes it active', `${createdP.status} ${paidTrial.status}`);

  console.log('\nentitlement overrides');
  const override = (key, method, body, cookie = root.cookie) => request(method, `/api/admin/tenants/${tenantA?.id}/entitlements/${key}`, { cookie, body });
  const wrongKind = await override('payroll', 'PUT', { value: 5, reason: 'قيمة من نوع خاطئ' });
  ok(wrongKind.status === 400, 'a feature takes true or false only', String(wrongKind.status));
  const unknownKey = await override('teleport', 'PUT', { value: true, reason: 'ميزة غير موجودة' });
  ok(unknownKey.status === 404, 'an unknown key is refused', String(unknownKey.status));
  const disabled = await override('payroll_export', 'PUT', { value: false, reason: 'اختبار دخاني: تعطيل الكشف' });
  ok(disabled.status === 200, 'super_admin disables a feature for one tenant', `${disabled.status} ${disabled.text.slice(0, 100)}`);
  const overrideAsSupport = await override('payroll_export', 'PUT', { value: true, reason: 'محاولة من الدعم' }, supportCookie);
  ok(overrideAsSupport.status === 403, 'support cannot set overrides', String(overrideAsSupport.status));
  const exportOff = (await entitlementsOf(tenantA?.id)).find((e) => e.key === 'payroll_export');
  ok(exportOff?.value === false && exportOff?.source === 'override', 'the resolved value follows the override');
  const cleared = await override('payroll_export', 'DELETE', { reason: 'اختبار دخاني: العودة للباقة' });
  const exportBack = (await entitlementsOf(tenantA?.id)).find((e) => e.key === 'payroll_export');
  ok(cleared.status === 200 && exportBack?.source !== 'override' && exportBack?.value === true, 'clearing returns the key to the plan value');

  const payrollOff = await override('payroll', 'PUT', { value: false, reason: 'اختبار دخاني: تعطيل المرتبات' });
  const blockedPayroll = await request('GET', '/api/payroll/weeks/2020-01-05', { cookie: ownerCookie });
  ok(payrollOff.status === 200 && blockedPayroll.status === 403 && blockedPayroll.json?.code === 'plan_limit', 'a disabled payroll feature is enforced by its API');
  await override('payroll', 'DELETE', { reason: 'اختبار دخاني: إعادة المرتبات' });

  const servicesOff = await override('optional_services', 'PUT', { value: false, reason: 'اختبار دخاني: تعطيل الخدمات' });
  const blockedServices = await request('GET', '/api/services', { cookie: ownerCookie });
  ok(servicesOff.status === 200 && blockedServices.status === 403 && blockedServices.json?.code === 'plan_limit', 'disabled optional services are enforced by their API');
  await override('optional_services', 'DELETE', { reason: 'اختبار دخاني: إعادة الخدمات' });

  const portalOff = await override('courier_portal', 'PUT', { value: false, reason: 'اختبار دخاني: تعطيل البورتال' });
  const blockedPortal = await request('POST', '/api/portal/login', { body: { slug: tenantA?.slug, username: 'missing-user', password: 'irrelevant-password' } });
  ok(portalOff.status === 200 && blockedPortal.status === 403 && blockedPortal.json?.code === 'plan_limit', 'a disabled courier portal is enforced before account lookup');
  await override('courier_portal', 'DELETE', { reason: 'اختبار دخاني: إعادة البورتال' });

  console.log('\nprofile and slug');
  const profile = (body) => request('PATCH', `/api/admin/tenants/${tenantB?.id}/profile`, { cookie: root.cookie, body });
  const profileNoReason = await profile({ company_name: 'اسم جديد للاختبار' });
  ok(profileNoReason.status === 400 && profileNoReason.json?.field === 'reason', 'profile edits need a reason');
  const slugTakenOnEdit = await profile({ slug: 'fast-delivery', reason: 'اختبار دخاني: رابط مستخدم' });
  ok(slugTakenOnEdit.status === 400 && slugTakenOnEdit.json?.field === 'slug', 'a slug in use is refused on edit');
  const renamed = await profile({ company_name: `شركة معدلة ${run}`, slug: `smoke-${run}-renamed`, reason: 'اختبار دخاني: تعديل الملف' });
  ok(renamed.status === 200 && renamed.json?.vendor?.slug === `smoke-${run}-renamed`, 'super_admin renames a tenant and changes its slug', `${renamed.status} ${renamed.text.slice(0, 100)}`);
  const newPage = await request('GET', `/v/smoke-${run}-renamed`);
  const oldPage = await request('GET', `/v/smoke-${run}-b`);
  // /v/[slug] streams (it has a loading.tsx), so an unknown slug shows the not-found page with status 200.
  ok(
    newPage.status === 200 && newPage.text.includes(`شركة معدلة ${run}`) && oldPage.text.includes('الصفحة غير موجودة') && !oldPage.text.includes(`شركة معدلة ${run}`),
    'the application page moves to the new slug; the old one shows not found (no redirect)'
  );

  console.log('\nbulk actions');
  const bulk = (body, cookie = root.cookie) => request('POST', '/api/admin/tenants/bulk', { cookie, body });
  const bulkNoReason = await bulk({ action: 'suspend', vendor_ids: [tenantB?.id] });
  ok(bulkNoReason.status === 400 && bulkNoReason.json?.field === 'reason', 'bulk actions need a reason');
  const bulkAsSupport = await bulk({ action: 'suspend', vendor_ids: [tenantB?.id], reason: 'محاولة من الدعم' }, supportCookie);
  ok(bulkAsSupport.status === 403, 'support cannot run bulk actions', String(bulkAsSupport.status));
  const bulkExtend = await bulk({ action: 'extend_trial', vendor_ids: [tenantB?.id, 'v-999'], days: 5, reason: 'اختبار دخاني: تمديد جماعي' });
  ok(bulkExtend.status === 200 && bulkExtend.json?.done?.length === 0 && bulkExtend.json?.skipped?.length === 2, 'extend trial skips a paid tenant and an unknown id, with reasons', bulkExtend.text.slice(0, 160));
  const bulkSuspend = await bulk({ action: 'suspend', vendor_ids: [tenantB?.id], reason: 'اختبار دخاني: إيقاف جماعي' });
  const bulkReactivate = await bulk({ action: 'reactivate', vendor_ids: [tenantB?.id], reason: 'اختبار دخاني: إعادة جماعية' });
  ok(bulkSuspend.json?.done?.length === 1 && bulkReactivate.json?.done?.length === 1, 'bulk suspend, then bulk reactivate');

  console.log('\nplans and coupons');
  const planBody = { code: `smoke-${run}`, name: 'باقة اختبار', description: '', monthly_price_piasters: 12_345, annual_price_piasters: 123_450, trial_days: 7, entitlements: { max_active_couriers: 5 }, sort_order: 99 };
  const fractionalPlan = await request('POST', '/api/admin/plans', { cookie: root.cookie, body: { ...planBody, monthly_price_piasters: 123.45 } });
  ok(fractionalPlan.status === 400 && fractionalPlan.json?.field === 'monthly_price_piasters', 'plan prices must be integer piasters');
  const planAsSupport = await request('POST', '/api/admin/plans', { cookie: supportCookie, body: planBody });
  ok(planAsSupport.status === 403, 'support cannot edit the catalogue', String(planAsSupport.status));
  const plan = await request('POST', '/api/admin/plans', { cookie: root.cookie, body: planBody });
  const planId = plan.json?.plan?.id;
  ok(plan.status === 201 && plan.json?.plan?.monthly_price_piasters === 12_345, 'super_admin creates a plan', `${plan.status} ${plan.text.slice(0, 120)}`);
  const repriced = await request('PATCH', `/api/admin/plans/${planId}`, { cookie: root.cookie, body: { monthly_price_piasters: 13_000 } });
  ok(repriced.status === 200 && repriced.json?.plan?.monthly_price_piasters === 13_000, 'a price change needs no reason');
  const archiveNoReason = await request('PATCH', `/api/admin/plans/${planId}`, { cookie: root.cookie, body: { is_archived: true } });
  ok(archiveNoReason.status === 400, 'archiving needs a reason', String(archiveNoReason.status));
  const archived = await request('PATCH', `/api/admin/plans/${planId}`, { cookie: root.cookie, body: { is_archived: true, reason: 'اختبار دخاني: أرشفة' } });
  ok(archived.status === 200 && archived.json?.plan?.is_archived === true, 'super_admin archives a plan');
  const onArchived = await provision(tenantBody('c', { plan_id: planId }));
  ok(onArchived.status === 400 && onArchived.json?.field === 'plan_id', 'an archived plan is not offered to new tenants', String(onArchived.status));
  // D8: a list-price change leaves existing subscriptions alone; an entitlement change applies at once.
  const growth = (await request('GET', '/api/admin/plans', { cookie: root.cookie })).json?.plans?.find((p) => p.id === 'pl-growth');
  const originalGrowthPrice = growth?.monthly_price_piasters ?? 99_900;
  const changedGrowthPrice = originalGrowthPrice + 10_000;
  const growthPrice = await request('PATCH', '/api/admin/plans/pl-growth', { cookie: root.cookie, body: { monthly_price_piasters: changedGrowthPrice } });
  const listAfterPrice = await request('GET', `/admin/tenants?q=smoke-${run}-renamed`, { cookie: root.cookie });
  const lockedPrice = piastersText(originalGrowthPrice);
  const changedPrice = piastersText(changedGrowthPrice);
  ok(
    growthPrice.status === 200 && listAfterPrice.text.includes(lockedPrice) && !listAfterPrice.text.includes(changedPrice),
    "a plan price change does not reprice a subscribed tenant's MRR",
    `${lockedPrice} / ${changedPrice}`
  );
  await request('PATCH', '/api/admin/plans/pl-growth', { cookie: root.cookie, body: { monthly_price_piasters: originalGrowthPrice } });
  const moreCouriers = { ...(growth?.entitlements ?? {}), max_active_couriers: 120 };
  const entitlementNoReason = await request('PATCH', '/api/admin/plans/pl-growth', { cookie: root.cookie, body: { entitlements: moreCouriers } });
  ok(entitlementNoReason.status === 400, 'changing the entitlements of a plan in use needs a reason', String(entitlementNoReason.status));
  await request('PATCH', '/api/admin/plans/pl-growth', { cookie: root.cookie, body: { entitlements: moreCouriers, reason: 'اختبار دخاني: رفع الحد' } });
  const couriersB = (await entitlementsOf(tenantB?.id)).find((e) => e.key === 'max_active_couriers');
  await request('PATCH', '/api/admin/plans/pl-growth', { cookie: root.cookie, body: { entitlements: growth?.entitlements ?? {}, reason: 'اختبار دخاني: إرجاع الحد' } });
  const couriersBack = (await entitlementsOf(tenantB?.id)).find((e) => e.key === 'max_active_couriers');
  ok(couriersB?.value === 120 && couriersBack?.value === 100, "a plan's entitlement change reaches its tenants at once", `${couriersB?.value} ${couriersBack?.value}`);
  const deleteUsed = await request('DELETE', '/api/admin/plans/pl-growth', { cookie: root.cookie, body: { reason: 'اختبار دخاني: حذف باقة مستخدمة' } });
  ok(deleteUsed.status === 409, 'a plan in use cannot be deleted (archive it instead)', String(deleteUsed.status));
  const deleted = await request('DELETE', `/api/admin/plans/${planId}`, { cookie: root.cookie, body: { reason: 'اختبار دخاني: حذف' } });
  ok(deleted.status === 200, 'an unused plan can be deleted', String(deleted.status));
  const couponCode = `SMOKE${run.toUpperCase()}`;
  const coupon = await request('POST', '/api/admin/coupons', {
    cookie: root.cookie,
    body: { code: couponCode, description: '', discount_type: 'percent', percent: 10, plan_ids: null, interval: null, starts_on: today, ends_on: null, max_redemptions: 5, once_per_tenant: true },
  });
  const couponId = coupon.json?.coupon?.id;
  ok(coupon.status === 201 && coupon.json?.coupon?.code === couponCode, 'super_admin creates a coupon', `${coupon.status} ${coupon.text.slice(0, 120)}`);
  const preview = await request('POST', '/api/admin/coupons/preview', { cookie: root.cookie, body: { code: couponCode.toLowerCase(), plan_id: 'pl-growth', interval: 'monthly' } });
  const expectedDiscount = Math.floor((originalGrowthPrice * 10) / 100);
  const expectedNet = originalGrowthPrice - expectedDiscount;
  ok(
    preview.json?.ok === true && preview.json?.list_piasters === originalGrowthPrice && preview.json?.discount_piasters === expectedDiscount && preview.json?.net_piasters === expectedNet,
    'preview: 10% follows the current plan price using integer piasters',
    preview.text.slice(0, 120)
  );
  const lockedDiscount = await request('PATCH', `/api/admin/coupons/${couponId}`, { cookie: root.cookie, body: { percent: 50 } });
  ok(lockedDiscount.status === 400 && lockedDiscount.json?.field === 'percent', 'the discount cannot change after creation');
  const couponOff = await request('PATCH', `/api/admin/coupons/${couponId}`, { cookie: root.cookie, body: { is_active: false } });
  const previewOff = await request('POST', '/api/admin/coupons/preview', { cookie: root.cookie, body: { code: couponCode, plan_id: 'pl-growth', interval: 'monthly' } });
  ok(couponOff.status === 200 && previewOff.json?.ok === false, 'a deactivated coupon no longer applies');

  console.log('\nstaff emergency actions');
  const resetNoReason = await request('POST', `/api/admin/staff/${ownerA?.id}/password`, { cookie: root.cookie, body: {} });
  ok(resetNoReason.status === 400 && resetNoReason.json?.field === 'reason', 'a staff password reset needs a reason');
  const resetAsSupport = await request('POST', `/api/admin/staff/${ownerA?.id}/password`, { cookie: supportCookie, body: { reason: 'محاولة من الدعم' } });
  ok(resetAsSupport.status === 403, 'support cannot reset staff passwords', String(resetAsSupport.status));
  const reset = await request('POST', `/api/admin/staff/${ownerA?.id}/password`, { cookie: root.cookie, body: { reason: 'اختبار دخاني: نسي كلمة المرور' } });
  ok(reset.status === 200 && typeof reset.json?.initial_password === 'string' && !hasSecret(reset.text), 'super_admin resets a tenant member password (shown once, no hash)');
  const oldOwnerPassword = await request('POST', '/api/staff/login', { body: { email: ownerA?.email, password: ownerPassword } });
  ok(oldOwnerPassword.status === 401, 'the previous password stops working', String(oldOwnerPassword.status));
  const openSession = await request('GET', '/api/supervisors', { cookie: ownerCookie });
  ok(openSession.status === 401, "the reset ends the member's open dashboard session", String(openSession.status));
  const deactivatedOwner = await request('PATCH', `/api/admin/staff/${ownerA?.id}`, { cookie: root.cookie, body: { is_active: false, reason: 'اختبار دخاني: حساب مخترق' } });
  ok(deactivatedOwner.status === 200 && deactivatedOwner.json?.member?.is_active === false && !hasSecret(deactivatedOwner.text), 'super_admin deactivates a tenant owner');
  const blockedOwner = await request('POST', '/api/staff/login', { body: { email: ownerA?.email, password: reset.json?.initial_password } });
  ok(blockedOwner.status === 401, 'a deactivated member cannot sign in', String(blockedOwner.status));
  const reactivatedOwner = await request('PATCH', `/api/admin/staff/${ownerA?.id}`, { cookie: root.cookie, body: { is_active: true, reason: 'اختبار دخاني: إعادة التفعيل' } });
  ok(reactivatedOwner.status === 200 && reactivatedOwner.json?.member?.is_active === true, 'and reactivates them');

  console.log('\nsupport session (view as tenant)');
  const supportNoReason = await request('POST', '/api/admin/tenants/v-001/impersonate', { cookie: supportCookie, body: {} });
  ok(supportNoReason.status === 400 && supportNoReason.json?.field === 'reason', 'a support session needs a reason');
  const started = await request('POST', '/api/admin/tenants/v-001/impersonate', { cookie: supportCookie, body: { reason: 'اختبار دخاني: تذكرة دعم' } });
  const supportSession = cookieFrom(started.setCookie, 'ecourier_support');
  ok(started.status === 200 && supportSession && /HttpOnly/i.test(started.setCookie), 'support opens a session on a tenant', String(started.status));
  const dashboard = await request('GET', '/dashboard', { cookie: supportSession });
  ok(dashboard.status === 200 && dashboard.text.includes('جلسة إدارة المنصة للعرض فقط') && !hasSecret(dashboard.text), 'the real dashboard renders with the support banner', String(dashboard.status));
  const now = new Date();
  const sunday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - now.getUTCDay())).toISOString().slice(0, 10);
  const week = await request('GET', `/api/payroll/weeks/${sunday}`, { cookie: supportSession });
  ok(week.status === 200 && !/"national_id":"\d{14}"/.test(week.text), 'reads work, with national ids masked', String(week.status));
  const applicantId = week.json?.couriers?.[0]?.id;
  for (const [method, path, body] of [
    ['PATCH', '/api/vendors/v-001', { company_name: 'محاولة كتابة' }],
    ['POST', `/api/applicants/${applicantId}/notes`, { message: 'محاولة من جلسة الدعم', isPublic: false }],
    ['PATCH', `/api/applicants/${applicantId}/status`, { status: 'rejected' }],
    ['PUT', '/api/payroll/payslips', {}],
  ]) {
    const write = await request(method, path, { cookie: supportSession, body });
    ok(write.status === 403 && write.json?.code === 'support_read_only', `support session: ${method} ${path.replace(String(applicantId), ':id')} → 403 support_read_only`, `${write.status} ${write.json?.code}`);
  }
  const documents = await request('GET', `/api/applicants/${applicantId}/documents`, { cookie: supportSession });
  ok(Boolean(applicantId) && documents.status === 403, 'identity documents are refused during the session', String(documents.status));
  const ended = await request('POST', '/api/admin/impersonation/end', { cookie: supportSession });
  ok(ended.status === 200 && /ecourier_support=;/.test(ended.setCookie), 'ending the session clears its cookie');
  const supportEvents = await request('GET', '/api/admin/audit?vendorId=v-001&action=tenant.impersonation_started&action=tenant.impersonation_ended&limit=10', { cookie: root.cookie });
  const supportKinds = new Set((supportEvents.json?.events ?? []).map((e) => e.action));
  ok(supportKinds.has('tenant.impersonation_started') && supportKinds.has('tenant.impersonation_ended'), 'start and end of the session are audited');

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
  const lateSupport = await request('POST', '/api/admin/tenants/v-001/impersonate', { cookie: supportCookie, body: { reason: 'اختبار دخاني: جلسة قبل التعطيل' } });
  const lateSession = cookieFrom(lateSupport.setCookie, 'ecourier_support');
  const lateBefore = await request('GET', '/api/supervisors', { cookie: lateSession });
  const deactivated = await request('PATCH', `/api/admin/operators/${supportRow?.id}`, { cookie: root.cookie, body: { is_active: false, reason: 'نهاية الاختبار الدخاني' } });
  ok(deactivated.status === 200 && deactivated.json?.is_active === false, 'super_admin deactivates the support operator');
  const deadSession = await request('GET', '/api/admin/audit', { cookie: supportCookie });
  ok(deadSession.status === 401, "the deactivated operator's session stops at once", String(deadSession.status));
  const lateAfter = await request('GET', '/api/supervisors', { cookie: lateSession });
  ok(lateBefore.status === 200 && lateAfter.status === 401, "deactivating the operator also ends their open support session", `${lateBefore.status} ${lateAfter.status}`);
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
