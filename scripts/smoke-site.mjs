#!/usr/bin/env node
/**
 * Platform website and CMS smoke test against a running dev server (default http://localhost:3000).
 *
 *   npm run dev                       # one terminal
 *   node scripts/smoke-site.mjs       # another
 *
 * Reads PLATFORM_BOOTSTRAP_EMAIL / PLATFORM_BOOTSTRAP_PASSWORD from .env like `next dev` (shell
 * variables win), never prints them. Edits the draft, publishes, and at the end restores and
 * republishes the version that was live when it started, so the website looks as it did before.
 * Exit code 1 on any failure.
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

const run = Date.now().toString(36);
// Rate limits key on the first X-Forwarded-For entry; a fresh address per run keeps reruns independent.
const IP = `10.${(Date.now() >> 16) & 255}.${(Date.now() >> 8) & 255}.${Date.now() & 255}`;

async function request(method, path, { cookie, body, form, origin = BASE, headers = {} } = {}) {
  const all = { Origin: origin, 'X-Forwarded-For': IP, ...headers };
  if (cookie) all.Cookie = cookie;
  if (body !== undefined) all['Content-Type'] = 'application/json';
  const res = await fetch(`${BASE}${path}`, { method, headers: all, body: form ?? (body === undefined ? undefined : JSON.stringify(body)), redirect: 'manual' });
  const buffer = Buffer.from(await res.arrayBuffer());
  const text = buffer.toString('utf8');
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* HTML, image or empty */
  }
  return { status: res.status, json, text, buffer, headers: res.headers, setCookie: res.headers.get('set-cookie') ?? '' };
}

const cookieFrom = (setCookie, name) => {
  const match = new RegExp(`${name}=([^;]*)`).exec(setCookie);
  return match && match[1] ? `${name}=${match[1]}` : null;
};

async function adminLogin(email, password) {
  const res = await request('POST', '/api/admin/login', { body: { email, password } });
  return { ...res, cookie: cookieFrom(res.setCookie, 'ecourier_admin') };
}

// A 1×1 PNG, and the same bytes as an SVG claim, to check the type sniffing.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

function fileForm(bytes, name, type) {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type }), name);
  return form;
}

async function main() {
  console.log(`site smoke against ${BASE}`);

  console.log('\nanonymous');
  for (const [method, path] of [['GET', '/api/admin/site'], ['PUT', '/api/admin/site/settings'], ['POST', '/api/admin/site/publish'], ['GET', '/api/admin/site/leads']]) {
    const res = await request(method, path, { body: method === 'GET' ? undefined : {} });
    ok(res.status === 401, `${method} ${path} → 401 without session`, String(res.status));
  }

  const root = await adminLogin(ROOT_EMAIL, ROOT_PASSWORD);
  ok(root.status === 200 && root.cookie, 'bootstrap operator signs in', String(root.status));
  const get = () => request('GET', '/api/admin/site', { cookie: root.cookie });
  const initial = await get();
  ok(initial.status === 200 && Array.isArray(initial.json?.draft?.pages) && typeof initial.json?.draft_revision === 'number', 'the editor state loads');
  const liveVersion = initial.json?.versions?.[0]?.id;
  let revision = initial.json?.draft_revision;
  const home = initial.json?.draft?.pages?.find((p) => p.kind === 'home');
  const hero = home?.sections?.find((s) => s.type === 'hero');
  ok(Boolean(home && hero), 'the draft has a home page with a hero');

  // A support operator, to check that reads are allowed and writes are not.
  const supportEmail = `smoke-site-${run}@ecourier.test`;
  const createdSupport = await request('POST', '/api/admin/operators', { cookie: root.cookie, body: { name: 'دعم الموقع', email: supportEmail, role: 'support' } });
  const supportLogin = await adminLogin(supportEmail, createdSupport.json?.initial_password);
  const supportPassword = `Support-${run}-2026x`;
  const changed = await request('POST', '/api/admin/password', { cookie: supportLogin.cookie, body: { current_password: createdSupport.json?.initial_password, new_password: supportPassword } });
  const support = cookieFrom(changed.setCookie, 'ecourier_admin');
  ok(createdSupport.status === 201 && Boolean(support), 'a temporary support operator is ready');

  console.log('\ndraft edits');
  const heroPath = `/api/admin/site/pages/${home?.id}/sections/${hero?.id}`;
  const newTitle = `عنوان اختبار ${run}`;
  const edited = await request('PUT', heroPath, { cookie: root.cookie, body: { data: { ...hero?.data, title: newTitle }, revision } });
  ok(edited.status === 200 && edited.json?.draft_revision === revision + 1 && edited.json?.has_changes === true, 'a section edit lands in the draft and bumps the revision', `${edited.status} ${edited.text.slice(0, 120)}`);
  const stale = await request('PUT', heroPath, { cookie: root.cookie, body: { data: hero?.data, revision } });
  ok(stale.status === 409 && stale.json?.code === 'stale_revision', 'an edit on a stale revision is refused (409)', String(stale.status));
  revision = edited.json?.draft_revision;
  const unsafe = await request('PUT', heroPath, { cookie: root.cookie, body: { data: { ...hero?.data, primary: { label: 'اضغط', href: 'javascript:alert(1)' } }, revision } });
  ok(unsafe.status === 400 && unsafe.json?.field === 'primary' && Boolean(unsafe.json?.errors?.primary), 'a javascript: link is refused with its field', `${unsafe.status} ${unsafe.json?.field}`);
  const missing = await request('PUT', heroPath, { cookie: root.cookie, body: { data: { ...hero?.data, title: '' }, revision } });
  ok(missing.status === 400 && missing.json?.field === 'title', 'a required field cannot be emptied');
  const asSupport = await request('PUT', heroPath, { cookie: support, body: { data: hero?.data, revision } });
  ok(asSupport.status === 403, 'support cannot edit the draft', String(asSupport.status));
  const supportRead = await request('GET', '/api/admin/site', { cookie: support });
  ok(supportRead.status === 200 && supportRead.json?.draft_revision === revision, 'support reads the editor state');

  console.log('\neditor pages and preview');
  const liveHome = await request('GET', '/');
  ok(liveHome.status === 200 && !liveHome.text.includes(newTitle), 'the live home page does not show a draft edit', String(liveHome.status));
  for (const path of ['/admin/website', '/admin/website/leads', '/admin/website/preview']) {
    const anon = await request('GET', path);
    ok(anon.status >= 300 && anon.status < 400 && (anon.headers.get('location') ?? '').includes('/admin/login'), `${path} sends anonymous visitors to the operator login`, `${anon.status} ${anon.headers.get('location')}`);
    for (const [who, cookie] of [['super_admin', root.cookie], ['support', support]]) {
      const page = await request('GET', path, { cookie });
      ok(page.status === 200 && !/Application error|Unhandled Runtime Error/.test(page.text), `${path} renders for ${who}`, String(page.status));
    }
  }
  const draftPreview = await request('GET', '/admin/website/preview', { cookie: root.cookie });
  ok(draftPreview.text.includes(newTitle), 'the preview shows the draft');
  const editorAsRoot = await request('GET', '/admin/website', { cookie: root.cookie });
  const editorAsSupport = await request('GET', '/admin/website', { cookie: support });
  ok(
    editorAsRoot.text.includes('تجاهل التعديلات') && !editorAsSupport.text.includes('تجاهل التعديلات') && editorAsSupport.text.includes('التعديل والنشر لمدير المنصة'),
    'support gets the editor without its write controls'
  );

  console.log('\nsections and pages');
  const added = await request('POST', `/api/admin/site/pages/${home?.id}/sections`, { cookie: root.cookie, body: { type: 'faq', revision } });
  const addedId = added.json?.section_id;
  ok(added.status === 201 && added.json?.draft?.pages?.[0]?.sections?.at(-1)?.id === addedId, 'a new section is added at the end with sample content');
  revision = added.json?.draft_revision;
  const unknownType = await request('POST', `/api/admin/site/pages/${home?.id}/sections`, { cookie: root.cookie, body: { type: 'marquee', revision } });
  ok(unknownType.status === 400, 'an unknown section type is refused');
  const moved = await request('POST', `/api/admin/site/pages/${home?.id}/sections/${addedId}`, { cookie: root.cookie, body: { action: 'up', revision } });
  const sectionsAfterMove = moved.json?.draft?.pages?.[0]?.sections ?? [];
  ok(moved.status === 200 && sectionsAfterMove.at(-2)?.id === addedId, 'a section moves up');
  revision = moved.json?.draft_revision;
  const copy = await request('POST', `/api/admin/site/pages/${home?.id}/sections/${addedId}`, { cookie: root.cookie, body: { action: 'duplicate', revision } });
  ok(copy.status === 200 && typeof copy.json?.section_id === 'string', 'a section is duplicated');
  revision = copy.json?.draft_revision;
  const hidden = await request('PUT', `/api/admin/site/pages/${home?.id}/sections/${copy.json?.section_id}`, { cookie: root.cookie, body: { visible: false, revision } });
  ok(hidden.status === 200 && hidden.json?.draft?.pages?.[0]?.sections?.find((s) => s.id === copy.json?.section_id)?.visible === false, 'a section is hidden');
  revision = hidden.json?.draft_revision;
  for (const id of [copy.json?.section_id, addedId]) {
    const removed = await request('DELETE', `/api/admin/site/pages/${home?.id}/sections/${id}`, { cookie: root.cookie, body: { revision } });
    ok(removed.status === 200, 'a section is deleted', String(removed.status));
    revision = removed.json?.draft_revision ?? revision;
  }
  const slug = `smoke-${run}`;
  const page = await request('POST', '/api/admin/site/pages', { cookie: root.cookie, body: { title: 'صفحة اختبار', slug, revision } });
  ok(page.status === 201 && page.json?.draft?.pages?.some((p) => p.slug === slug && p.kind === 'custom'), 'a custom page is created', `${page.status} ${page.text.slice(0, 120)}`);
  revision = page.json?.draft_revision ?? revision;
  for (const [bad, label] of [[slug, 'a used slug'], ['admin', 'a reserved slug'], ['Not A Slug', 'a malformed slug']]) {
    const refused = await request('POST', '/api/admin/site/pages', { cookie: root.cookie, body: { title: 'صفحة أخرى', slug: bad, revision } });
    ok(refused.status === 400 && refused.json?.field === 'slug', `${label} is refused`, String(refused.status));
  }
  const builtinDelete = await request('DELETE', '/api/admin/site/pages/pg-pricing', { cookie: root.cookie, body: { revision } });
  ok(builtinDelete.status === 400, 'a built-in page cannot be deleted', String(builtinDelete.status));
  const homeHide = await request('PATCH', `/api/admin/site/pages/${home?.id}`, { cookie: root.cookie, body: { visible: false, revision } });
  ok(homeHide.status === 400, 'the home page cannot be hidden', String(homeHide.status));
  const customId = page.json?.page_id;
  const renamed = await request('PATCH', `/api/admin/site/pages/${customId}`, { cookie: root.cookie, body: { title: 'صفحة اختبار معدلة', show_in_nav: true, seo_description: 'وصف للبحث', revision } });
  ok(renamed.status === 200 && renamed.json?.draft?.pages?.find((p) => p.id === customId)?.show_in_nav === true, 'page settings are edited');
  revision = renamed.json?.draft_revision ?? revision;

  console.log('\nsettings');
  const settings = renamed.json?.draft?.settings ?? initial.json?.draft?.settings;
  const badSettings = await request('PUT', '/api/admin/site/settings', { cookie: root.cookie, body: { settings: { ...settings, contact_email: 'not-mail' }, revision } });
  ok(badSettings.status === 400 && badSettings.json?.field === 'contact_email', 'a malformed contact email is refused');
  const goodSettings = await request('PUT', '/api/admin/site/settings', { cookie: root.cookie, body: { settings: { ...settings, announcement_text: `إعلان اختبار ${run}` }, revision } });
  ok(goodSettings.status === 200 && goodSettings.json?.draft?.settings?.announcement_text === `إعلان اختبار ${run}`, 'global settings are saved to the draft');
  revision = goodSettings.json?.draft_revision ?? revision;

  console.log('\nmedia');
  const uploaded = await request('POST', '/api/admin/site/media', { cookie: root.cookie, form: fileForm(PNG, 'logo.png', 'image/png') });
  ok(uploaded.status === 201 && /^m-[a-f0-9]{16}$/.test(uploaded.json?.id ?? ''), 'an image is uploaded', `${uploaded.status} ${uploaded.text.slice(0, 100)}`);
  const served = await request('GET', uploaded.json?.url ?? '/api/site/media/none');
  ok(served.status === 200 && served.headers.get('content-type') === 'image/png' && /immutable/.test(served.headers.get('cache-control') ?? '') && served.headers.get('x-content-type-options') === 'nosniff', 'the image is served publicly with an immutable cache');
  const svg = await request('POST', '/api/admin/site/media', { cookie: root.cookie, form: fileForm(SVG, 'logo.svg', 'image/svg+xml') });
  ok(svg.status === 400, 'an SVG is refused', String(svg.status));
  const traversal = await request('GET', '/api/site/media/..%2F..%2Fpackage.json');
  ok(traversal.status === 404, 'a path outside the media folder answers 404', String(traversal.status));
  const mediaAsSupport = await request('POST', '/api/admin/site/media', { cookie: support, form: fileForm(PNG, 'x.png', 'image/png') });
  ok(mediaAsSupport.status === 403, 'support cannot upload', String(mediaAsSupport.status));
  const withLogo = goodSettings.json?.draft?.settings;
  const logoSaved = await request('PUT', '/api/admin/site/settings', { cookie: root.cookie, body: { settings: { ...withLogo, logo: { media_id: uploaded.json?.id, alt: 'شعار' } }, revision } });
  ok(logoSaved.status === 200 && logoSaved.json?.draft?.settings?.logo?.media_id === uploaded.json?.id, 'the uploaded image is used in the content');
  revision = logoSaved.json?.draft_revision ?? revision;

  console.log('\npublish, discard, restore');
  const publishAsSupport = await request('POST', '/api/admin/site/publish', { cookie: support, body: { revision } });
  ok(publishAsSupport.status === 403, 'support cannot publish', String(publishAsSupport.status));
  const published = await request('POST', '/api/admin/site/publish', { cookie: root.cookie, body: { note: `اختبار دخاني ${run}`, revision } });
  ok(published.status === 200 && published.json?.has_changes === false && published.json?.versions?.[0]?.note === `اختبار دخاني ${run}`, 'publishing makes the draft live and records a version', `${published.status} ${published.text.slice(0, 120)}`);
  revision = published.json?.draft_revision ?? revision;
  ok((await request('GET', '/')).text.includes(newTitle), 'the live home page shows the edit after publishing');
  const nothing = await request('POST', '/api/admin/site/publish', { cookie: root.cookie, body: { revision } });
  ok(nothing.status === 409, 'publishing with no changes is refused', String(nothing.status));
  const pageAfterPublish = await request('PATCH', `/api/admin/site/pages/${customId}`, { cookie: root.cookie, body: { title: 'تعديل سيتم تجاهله', revision } });
  revision = pageAfterPublish.json?.draft_revision ?? revision;
  const discarded = await request('POST', '/api/admin/site/discard', { cookie: root.cookie, body: { revision } });
  ok(discarded.status === 200 && discarded.json?.has_changes === false && discarded.json?.draft?.pages?.find((p) => p.id === customId)?.title === 'صفحة اختبار معدلة', 'discard returns the draft to the published content');
  revision = discarded.json?.draft_revision ?? revision;

  console.log('\npublic pages');
  for (const path of ['/', '/features', '/pricing', '/customers', '/about', '/faq', '/contact', '/terms', '/privacy']) {
    const page = await request('GET', path);
    ok(page.status === 200 && !/Application error|Unhandled Runtime Error/.test(page.text), `${path} renders`, String(page.status));
  }
  ok((await request('GET', '/no-such-page')).status === 404, 'an unknown page answers 404');
  ok((await request('GET', `/${slug}`)).status === 200, 'a published custom page is public');
  ok((await request('GET', '/')).text.includes(`href="/${slug}"`), 'and linked from the menu');
  let sitemap = await request('GET', '/sitemap.xml');
  ok(sitemap.status === 200 && sitemap.text.includes(`/${slug}</loc>`), 'and listed in the sitemap');
  const robots = await request('GET', '/robots.txt');
  ok(robots.status === 200 && /Disallow: \/admin/.test(robots.text) && /Disallow: \/api\//.test(robots.text), 'robots.txt keeps crawlers out of the console and the API');
  const hideCustom = await request('PATCH', `/api/admin/site/pages/${customId}`, { cookie: root.cookie, body: { visible: false, revision } });
  revision = hideCustom.json?.draft_revision ?? revision;
  ok(hideCustom.status === 200 && (await request('GET', `/${slug}`)).status === 200, 'hiding a page in the draft leaves it live until publishing');
  const publishHidden = await request('POST', '/api/admin/site/publish', { cookie: root.cookie, body: { note: `إخفاء صفحة الاختبار ${run}`, revision } });
  revision = publishHidden.json?.draft_revision ?? revision;
  const hiddenLive = await request('GET', `/${slug}`);
  ok(publishHidden.status === 200 && hiddenLive.status === 404, 'once published, a hidden page answers 404', `${publishHidden.status} ${hiddenLive.status}`);
  sitemap = await request('GET', '/sitemap.xml');
  ok(!sitemap.text.includes(`/${slug}</loc>`) && !(await request('GET', '/')).text.includes(`href="/${slug}"`), 'and leaves the sitemap and the menu');
  const hiddenPreview = await request('GET', `/admin/website/preview/${slug}`, { cookie: root.cookie });
  ok(hiddenPreview.status === 200, 'the preview still opens a hidden page', String(hiddenPreview.status));
  const events = await request('GET', '/api/admin/audit?action=site.published&action=site.draft_discarded&limit=10', { cookie: root.cookie });
  const kinds = new Set((events.json?.events ?? []).map((e) => e.action));
  ok(kinds.has('site.published') && kinds.has('site.draft_discarded'), 'publish and discard are audited');

  console.log('\ncontact requests');
  const lead = { name: 'مدير اختبار', company: `شركة اختبار ${run}`, phone: '01012345678', email: 'ops@example.com', fleet_size: '50', message: 'نريد عرضًا', page: '/contact', website: '' };
  const crossSite = await request('POST', '/api/site/leads', { body: lead, origin: 'https://evil.example' });
  ok(crossSite.status === 403, 'a cross-site submission is refused', String(crossSite.status));
  const badPhone = await request('POST', '/api/site/leads', { body: { ...lead, phone: '123' } });
  ok(badPhone.status === 400 && badPhone.json?.field === 'phone', 'a bad mobile number is refused with its field');
  const accepted = await request('POST', '/api/site/leads', { body: lead });
  ok(accepted.status === 201, 'a valid request is accepted', String(accepted.status));
  const bot = await request('POST', '/api/site/leads', { body: { ...lead, company: `روبوت ${run}`, website: 'http://spam.example' } });
  ok(bot.status === 201, 'a honeypot hit looks accepted');
  const inbox = await request('GET', '/api/admin/site/leads', { cookie: support });
  const mine = (inbox.json?.leads ?? []).find((l) => l.company === `شركة اختبار ${run}`);
  ok(inbox.status === 200 && mine?.status === 'new' && mine?.phone === '01012345678', 'support sees the request in the inbox');
  const summary = await request('GET', '/api/admin/site/leads?summary=1', { cookie: root.cookie });
  ok(
    summary.status === 200 && Number.isInteger(summary.json?.new_count) && summary.json.new_count > 0 && !Object.hasOwn(summary.json, 'leads'),
    'the sidebar summary exposes only the new-request count'
  );
  const overviewWithLead = await request('GET', '/admin', { cookie: root.cookie });
  ok(overviewWithLead.status === 200 && overviewWithLead.text.includes('/admin/website/leads') && overviewWithLead.text.includes('طلب تواصل جديد'), 'the admin overview links visibly to new contact requests');
  ok(!(inbox.json?.leads ?? []).some((l) => l.company === `روبوت ${run}`), 'the honeypot hit is not stored');
  const statusAsSupport = await request('PATCH', `/api/admin/site/leads/${mine?.id}`, { cookie: support, body: { status: 'contacted' } });
  ok(statusAsSupport.status === 403, 'support cannot change a request status', String(statusAsSupport.status));
  const contacted = await request('PATCH', `/api/admin/site/leads/${mine?.id}`, { cookie: root.cookie, body: { status: 'contacted' } });
  ok(contacted.status === 200 && contacted.json?.lead?.status === 'contacted', 'super_admin marks it contacted');
  for (let i = 0; i < 3; i += 1) await request('POST', '/api/site/leads', { body: { ...lead, phone: '1' } });
  const limited = await request('POST', '/api/site/leads', { body: lead });
  ok(limited.status === 429, 'the sixth request in an hour is rate-limited', String(limited.status));

  console.log('\ncleanup');
  const restored = await request('POST', `/api/admin/site/versions/${liveVersion}/restore`, { cookie: root.cookie, body: { revision } });
  ok(restored.status === 200 && restored.json?.has_changes === true, 'the version live at the start is restored into the draft', `${restored.status} ${restored.text.slice(0, 100)}`);
  revision = restored.json?.draft_revision ?? revision;
  const republished = await request('POST', '/api/admin/site/publish', { cookie: root.cookie, body: { note: 'استعادة بعد الاختبار الدخاني', revision } });
  ok(republished.status === 200, 'and published again');
  const finalHero = republished.json?.draft?.pages?.find((p) => p.kind === 'home')?.sections?.find((s) => s.type === 'hero');
  ok(finalHero?.data?.title === hero?.data?.title, 'the live website is back to its starting content');
  await request('PATCH', `/api/admin/operators/${createdSupport.json?.operator?.id ?? ''}`, { cookie: root.cookie, body: { is_active: false, reason: 'نهاية اختبار الموقع' } });

  console.log(`\n${checks - failures}/${checks} checks passed`);
  process.exit(failures ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
