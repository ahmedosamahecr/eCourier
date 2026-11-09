#!/usr/bin/env node
/**
 * RBAC smoke test against a running dev server (default http://localhost:3000).
 *
 *   npm run dev            # in one terminal
 *   node scripts/smoke-rbac.mjs
 *
 * Signs in with the seeded demo team (src/lib/mockData.ts, password demo1234) and checks, for the
 * routes in design.md §2.4: 401 without a cookie, 403 for a role without the permission, 2xx/404 for
 * a role with it, that vendorId from the client is ignored, that deactivating a member kills their
 * session, and that no response ever carries a password hash. Exit code 1 on any failure.
 */

const BASE = process.env.SMOKE_BASE_URL ?? 'http://localhost:3000';
const PASSWORD = process.env.SMOKE_STAFF_PASSWORD ?? 'demo1234';
const ACCOUNTS = {
  owner: 'owner@fastdelivery.eg',
  activations: 'mahmoud@fastdelivery.eg',
  recruiter: 'sara@fastdelivery.eg',
  accounts: 'omar@fastdelivery.eg',
  full: 'hoda@fastdelivery.eg',
};

let failures = 0;
let checks = 0;
const ok = (cond, label, extra = '') => {
  checks += 1;
  if (!cond) {
    failures += 1;
    console.log(`  FAIL  ${label}${extra ? ` — ${extra}` : ''}`);
  } else console.log(`  ok    ${label}`);
};

const sameOrigin = { Origin: BASE };

async function request(method, path, { cookie, body, form } = {}) {
  const headers = { ...sameOrigin };
  if (cookie) headers.Cookie = cookie;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${path}`, { method, headers, body: payload, redirect: 'manual' });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not json */
  }
  return { status: res.status, json, text, setCookie: res.headers.get('set-cookie') ?? '' };
}

async function login(email) {
  const res = await request('POST', '/api/staff/login', { body: { email, password: PASSWORD } });
  if (res.status !== 200) throw new Error(`login failed for ${email}: ${res.status} ${res.text}`);
  const match = /ecourier_staff=([^;]+)/.exec(res.setCookie);
  if (!match) throw new Error(`no cookie for ${email}`);
  return `ecourier_staff=${match[1]}`;
}

const hasHash = (text) => /password_hash|portal_password_hash|scrypt\$/.test(text);
const is2xxOr404 = (s) => (s >= 200 && s < 300) || s === 404;

async function main() {
  console.log(`RBAC smoke against ${BASE}`);
  const cookies = {};
  for (const [role, email] of Object.entries(ACCOUNTS)) cookies[role] = await login(email);
  console.log(`signed in as ${Object.keys(cookies).join(', ')}`);

  // Wrong password and unknown email share one answer; a deactivated account later gets the same.
  const bad = await request('POST', '/api/staff/login', { body: { email: ACCOUNTS.owner, password: 'nope-1234' } });
  const unknown = await request('POST', '/api/staff/login', { body: { email: 'ghost@fastdelivery.eg', password: PASSWORD } });
  ok(bad.status === 401 && unknown.status === 401 && bad.text === unknown.text, 'login: wrong password and unknown email answer alike');
  const crossSite = await fetch(`${BASE}/api/staff/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' }, body: JSON.stringify({ email: ACCOUNTS.owner, password: PASSWORD }) });
  ok(crossSite.status === 403, 'login: cross-site origin refused');

  // Discover ids with the owner.
  const week = await request('GET', '/api/payroll/weeks/2020-01-05', { cookie: cookies.owner });
  ok(week.status === 400 || week.status === 200, 'weeks: owner reaches the route', String(week.status));
  const team = await request('GET', '/api/supervisors', { cookie: cookies.owner });
  ok(team.status === 200 && Array.isArray(team.json?.supervisors), 'team: owner lists members');
  ok(!hasHash(team.text), 'team: no password hash in the list');
  const members = team.json?.supervisors ?? [];
  const activationsMember = members.find((m) => m.email === ACCOUNTS.activations);
  const ownerMember = members.find((m) => m.is_owner);
  ok(Boolean(ownerMember), 'team: owner row present');

  // A current applicant id: the pipeline page is HTML, so use the payroll week of the current Sunday.
  const today = new Date();
  const sunday = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - today.getUTCDay()));
  const weekStart = sunday.toISOString().slice(0, 10);
  const current = await request('GET', `/api/payroll/weeks/${weekStart}`, { cookie: cookies.accounts });
  ok(current.status === 200, 'weeks: accounts role reads the current week');
  ok(!hasHash(current.text), 'weeks: no password hash');
  ok(!/"national_id":"\d{14}"/.test(current.text), 'weeks: national ids are masked for payroll');
  const courier = current.json?.couriers?.[0];
  ok(Boolean(courier), 'weeks: at least one activated courier');
  const applicantId = courier?.id;

  // Per-route matrix: [method, path, body, permission holder, non-holder]
  const matrix = [
    ['GET', `/api/applicants/${applicantId}/notes`, undefined, 'recruiter', 'accounts'],
    ['POST', `/api/applicants/${applicantId}/notes`, { message: 'smoke note', isPublic: false }, 'recruiter', 'accounts'],
    ['GET', `/api/applicants/${applicantId}/documents`, undefined, 'activations', 'accounts'],
    ['PATCH', `/api/applicants/${applicantId}/supervisor`, { supervisorId: activationsMember?.id ?? null }, 'recruiter', 'accounts'],
    ['PATCH', `/api/applicants/${applicantId}/work`, {}, 'recruiter', 'accounts'],
    ['GET', `/api/payroll/payslips?applicantId=${applicantId}`, undefined, 'accounts', 'recruiter'],
    ['GET', `/api/payroll/weeks/${weekStart}`, undefined, 'accounts', 'activations'],
    ['GET', `/api/payroll/weeks/${weekStart}/payout-sheet`, undefined, 'accounts', 'recruiter'],
    ['GET', '/api/projects', undefined, 'accounts', null],
    ['POST', '/api/projects', { name: '' }, 'owner', 'accounts'],
    ['GET', '/api/services', undefined, 'recruiter', null],
    ['POST', '/api/services', { name: '' }, 'accounts', 'recruiter'],
    ['GET', '/api/supervisors', undefined, 'full', 'activations'],
    ['POST', '/api/supervisors', { name: '' }, 'owner', 'accounts'],
    ['PATCH', `/api/vendors/v-001`, { theme_color: '#FF9900' }, 'owner', 'accounts'],
    ['POST', `/api/vendors/v-001/logo`, undefined, 'owner', 'accounts'],
    ['POST', '/api/zones', { zoneName: '' }, 'full', 'recruiter'],
  ];

  console.log('\nroute matrix');
  for (const [method, path, body, holder, nonHolder] of matrix) {
    const label = `${method} ${path.replace(applicantId, ':id').replace(weekStart, ':week')}`;
    const anon = await request(method, path, { body });
    ok(anon.status === 401, `${label} → 401 without session`, String(anon.status));
    const allowed = await request(method, path, { cookie: cookies[holder], body });
    // 400 is fine for the deliberately invalid bodies above: the guard passed and validation ran.
    ok(is2xxOr404(allowed.status) || allowed.status === 400 || allowed.status === 409, `${label} → ${holder} allowed`, `${allowed.status} ${allowed.text.slice(0, 80)}`);
    ok(!hasHash(allowed.text), `${label} → no hash in response`);
    if (nonHolder) {
      const denied = await request(method, path, { cookie: cookies[nonHolder], body });
      ok(denied.status === 403, `${label} → ${nonHolder} forbidden`, String(denied.status));
    }
  }

  console.log('\ndecisions');
  const toActivated = await request('PATCH', `/api/applicants/${applicantId}/status`, { cookie: cookies.recruiter, body: { status: 'onboarding' } });
  ok(toActivated.status === 403, 'status: recruiter cannot move an activated courier (leaving a final stage)', String(toActivated.status));
  const sameStage = await request('PATCH', `/api/applicants/${applicantId}/status`, { cookie: cookies.activations, body: { status: 'activated' } });
  ok(sameStage.status === 200, 'status: activations role may touch final stages', String(sameStage.status));

  console.log('\ntenant isolation');
  const otherVendor = await request('PATCH', '/api/vendors/v-002', { cookie: cookies.owner, body: { theme_color: '#FF9900' } });
  ok(otherVendor.status === 404, "vendors: another company's id is 404", String(otherVendor.status));
  const forbiddenField = await request('PATCH', '/api/vendors/v-001', { cookie: cookies.owner, body: { subscription_status: 'active' } });
  ok(forbiddenField.status === 400, 'vendors: subscription_status is refused', String(forbiddenField.status));
  const slugField = await request('PATCH', '/api/vendors/v-001', { cookie: cookies.owner, body: { slug: 'hijack' } });
  ok(slugField.status === 400, 'vendors: slug is refused', String(slugField.status));
  const vendorIdIgnored = await request('GET', `/api/payroll/weeks/${weekStart}?vendorId=v-002`, { cookie: cookies.accounts });
  ok(vendorIdIgnored.status === 200 && vendorIdIgnored.json?.couriers?.every((c) => c.vendor_id === 'v-001'), 'weeks: vendorId query is ignored');

  console.log('\nteam rules');
  const demoteOwner = await request('PATCH', `/api/supervisors/${ownerMember?.id}`, { cookie: cookies.full, body: { role: 'accounts' } });
  ok(demoteOwner.status === 400, 'team: owner cannot be demoted', String(demoteOwner.status));
  const deleteOwner = await request('DELETE', `/api/supervisors/${ownerMember?.id}`, { cookie: cookies.full });
  ok(deleteOwner.status === 400, 'team: owner cannot be deleted', String(deleteOwner.status));
  const fullMember = members.find((m) => m.email === ACCOUNTS.full);
  const selfDeactivate = await request('PATCH', `/api/supervisors/${fullMember?.id}`, { cookie: cookies.full, body: { is_active: false } });
  ok(selfDeactivate.status === 400, 'team: nobody deactivates themselves', String(selfDeactivate.status));

  const created = await request('POST', '/api/supervisors', { cookie: cookies.owner, body: { name: 'عضو تجريبي', phone: '01011112222', email: 'smoke-member@fastdelivery.eg', role: 'recruiter' } });
  ok(created.status === 201 && typeof created.json?.initial_password === 'string', 'team: owner creates a member with a one-time password', `${created.status} ${created.text.slice(0, 120)}`);
  ok(!hasHash(created.text), 'team: creation response carries no hash');
  const dupe = await request('POST', '/api/supervisors', { cookie: cookies.owner, body: { name: 'عضو تجريبي', phone: '01011112222', email: 'SMOKE-MEMBER@fastdelivery.eg', role: 'recruiter' } });
  ok(dupe.status === 400 && dupe.json?.field === 'email', 'team: duplicate email (case-insensitive) refused', String(dupe.status));
  const noRole = await request('POST', '/api/supervisors', { cookie: cookies.owner, body: { name: 'بلا دور', phone: '01011113333', email: 'norole@fastdelivery.eg' } });
  ok(noRole.status === 400 && noRole.json?.field === 'role', 'team: role is required (no silent default)', String(noRole.status));

  const newId = created.json?.supervisor?.id;
  const newLogin = await request('POST', '/api/staff/login', { body: { email: 'smoke-member@fastdelivery.eg', password: created.json?.initial_password } });
  ok(newLogin.status === 200 && newLogin.json?.must_change_password === true, 'new member: signs in and must change password');
  const newCookie = `ecourier_staff=${/ecourier_staff=([^;]+)/.exec(newLogin.setCookie)?.[1]}`;
  const blockedUntilChange = await request('GET', '/api/projects', { cookie: newCookie });
  ok(blockedUntilChange.status === 403, 'new member: API blocked until the one-time password is changed', String(blockedUntilChange.status));
  const changed = await request('POST', '/api/staff/password', { cookie: newCookie, body: { current_password: created.json?.initial_password, new_password: 'fresh-pass-99' } });
  ok(changed.status === 200, 'new member: changes password', `${changed.status} ${changed.text.slice(0, 80)}`);
  const afterChange = `ecourier_staff=${/ecourier_staff=([^;]+)/.exec(changed.setCookie)?.[1]}`;
  const oldCookieDead = await request('GET', '/api/projects', { cookie: newCookie });
  ok(oldCookieDead.status === 401, 'new member: old token dies after a password change', String(oldCookieDead.status));
  const nowWorks = await request('GET', '/api/projects', { cookie: afterChange });
  ok(nowWorks.status === 200, 'new member: new token works', String(nowWorks.status));
  const stillNoTeam = await request('GET', '/api/supervisors', { cookie: afterChange });
  ok(stillNoTeam.status === 403, 'new member: recruiter cannot list the team', String(stillNoTeam.status));

  const deactivated = await request('PATCH', `/api/supervisors/${newId}`, { cookie: cookies.owner, body: { is_active: false } });
  ok(deactivated.status === 200 && deactivated.json?.is_active === false, 'team: owner deactivates the member');
  const deadSession = await request('GET', '/api/projects', { cookie: afterChange });
  ok(deadSession.status === 401, 'deactivated member: session stops at once', String(deadSession.status));
  const deadLogin = await request('POST', '/api/staff/login', { body: { email: 'smoke-member@fastdelivery.eg', password: 'fresh-pass-99' } });
  ok(deadLogin.status === 401 && deadLogin.text === bad.text, 'deactivated member: login answers like a wrong password');
  const removed = await request('DELETE', `/api/supervisors/${newId}`, { cookie: cookies.owner });
  ok(removed.status === 200, 'team: owner deletes the member');

  console.log('\npages');
  const anonPage = await fetch(`${BASE}/dashboard`, { redirect: 'manual' });
  ok(anonPage.status === 307 || anonPage.status === 308 || anonPage.status === 302, 'dashboard: redirects without a session', String(anonPage.status));
  ok((anonPage.headers.get('location') ?? '').includes('/dashboard/login'), 'dashboard: redirect target is the login page');
  const loginPage = await fetch(`${BASE}/dashboard/login`);
  ok(loginPage.status === 200, 'login page renders');
  const payrollAsRecruiter = await fetch(`${BASE}/dashboard/payroll`, { headers: { Cookie: cookies.recruiter } });
  const payrollHtml = await payrollAsRecruiter.text();
  ok(payrollAsRecruiter.status === 200 && payrollHtml.includes('ليس لديك صلاحية'), 'payroll page: recruiter sees the forbidden page');
  const pipelineAsAccounts = await fetch(`${BASE}/dashboard/pipeline`, { headers: { Cookie: cookies.accounts } });
  const pipelineHtml = await pipelineAsAccounts.text();
  ok(pipelineAsAccounts.status === 200 && pipelineHtml.includes('ليس لديك صلاحية'), 'pipeline page: accounts sees the forbidden page');
  const overviewAsAccounts = await fetch(`${BASE}/dashboard`, { headers: { Cookie: cookies.accounts } });
  const overviewHtml = await overviewAsAccounts.text();
  ok(overviewAsAccounts.status === 200 && !/"national_id":"\d{14}"/.test(overviewHtml), 'overview page: accounts gets no full national ids');
  ok(!hasHash(overviewHtml), 'overview page: no password hash in HTML');
  const settingsAsActivations = await fetch(`${BASE}/dashboard/settings`, { headers: { Cookie: cookies.activations } });
  ok(settingsAsActivations.status === 200 && (await settingsAsActivations.text()).includes('ليس لديك صلاحية'), 'settings page: activations sees the forbidden page');
  const openRedirect = await fetch(`${BASE}/dashboard/login?next=https://evil.example`, { headers: { Cookie: cookies.owner }, redirect: 'manual' });
  ok((openRedirect.headers.get('location') ?? '').startsWith('/dashboard') || openRedirect.headers.get('location') === `${BASE}/dashboard`, 'login: external next is ignored', openRedirect.headers.get('location') ?? '');

  console.log(`\n${checks - failures}/${checks} checks passed`);
  process.exit(failures ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
