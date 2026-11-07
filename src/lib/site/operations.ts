/**
 * Pure edits of the website draft (design.md D5, D15). Each takes the content and returns a new
 * copy or a refusal; the service persists the result under a revision check. Section data arrives
 * already validated against its schema. Messages are Arabic (UI).
 */
import { MAX_PAGES, MAX_SECTIONS_PER_PAGE, isSectionType, type FieldRecord, type SiteContent, type SitePage, type SiteSection } from './types.ts';
import { sectionSample } from './seed.ts';

export type OpResult<T> = { ok: true; value: T } | { ok: false; status: 400 | 404 | 409; error: string; field?: string };

const refuse = (status: 400 | 404 | 409, error: string, field?: string) => ({ ok: false as const, status, error, field });

/** Top-level paths the app already uses, plus files Next.js or the browser asks for. */
export const RESERVED_PAGE_SLUGS = [
  'admin', 'dashboard', 'v', 'api', 'login', 'logout', 'signup', 'register', 'static', 'assets', 'public',
  '_next', 'icons', 'media', 'site', 'preview', 'sitemap.xml', 'robots.txt', 'favicon.ico', 'sw.js',
];

const PAGE_SLUG = /^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$/;

export function normalizePageSlug(raw: string): string {
  return raw.trim().toLowerCase();
}

export function pageSlugProblem(raw: string, pages: readonly SitePage[], exceptId?: string): string | null {
  const slug = normalizePageSlug(raw);
  if (!PAGE_SLUG.test(slug) || slug.includes('--')) return 'الرابط من 2 إلى 40 حرفًا لاتينيًا صغيرًا أو رقمًا أو شرطة';
  if (RESERVED_PAGE_SLUGS.includes(slug)) return 'هذا الرابط محجوز';
  if (pages.some((p) => p.slug === slug && p.id !== exceptId)) return 'توجد صفحة بهذا الرابط';
  return null;
}

function locate(content: SiteContent, pageId: string, sectionId?: string) {
  const page = content.pages.find((p) => p.id === pageId) ?? null;
  const index = page && sectionId ? page.sections.findIndex((s) => s.id === sectionId) : -1;
  return { page, index };
}

export function addSection(content: SiteContent, pageId: string, type: unknown, newId: string): OpResult<{ content: SiteContent; section: SiteSection }> {
  if (!isSectionType(type)) return refuse(400, 'نوع سكشن غير معروف', 'type');
  const next = structuredClone(content);
  const { page } = locate(next, pageId);
  if (!page) return refuse(404, 'الصفحة غير موجودة');
  if (page.sections.length >= MAX_SECTIONS_PER_PAGE) return refuse(400, `الحد الأقصى ${MAX_SECTIONS_PER_PAGE} سكشن في الصفحة`);
  const section: SiteSection = { id: newId, type, visible: true, data: sectionSample(type) };
  page.sections.push(section);
  return { ok: true, value: { content: next, section } };
}

export function updateSection(content: SiteContent, pageId: string, sectionId: string, patch: { data?: FieldRecord; visible?: boolean }): OpResult<SiteContent> {
  const next = structuredClone(content);
  const { page, index } = locate(next, pageId, sectionId);
  if (!page || index < 0) return refuse(404, 'السكشن غير موجود');
  const section = page.sections[index];
  if (patch.data) section.data = patch.data;
  if (typeof patch.visible === 'boolean') section.visible = patch.visible;
  return { ok: true, value: next };
}

export function moveSection(content: SiteContent, pageId: string, sectionId: string, direction: 'up' | 'down'): OpResult<SiteContent> {
  const next = structuredClone(content);
  const { page, index } = locate(next, pageId, sectionId);
  if (!page || index < 0) return refuse(404, 'السكشن غير موجود');
  const target = direction === 'up' ? index - 1 : index + 1;
  if (target < 0 || target >= page.sections.length) return refuse(400, direction === 'up' ? 'السكشن في أول الصفحة' : 'السكشن في آخر الصفحة');
  [page.sections[index], page.sections[target]] = [page.sections[target], page.sections[index]];
  return { ok: true, value: next };
}

export function duplicateSection(content: SiteContent, pageId: string, sectionId: string, newId: string): OpResult<{ content: SiteContent; section: SiteSection }> {
  const next = structuredClone(content);
  const { page, index } = locate(next, pageId, sectionId);
  if (!page || index < 0) return refuse(404, 'السكشن غير موجود');
  if (page.sections.length >= MAX_SECTIONS_PER_PAGE) return refuse(400, `الحد الأقصى ${MAX_SECTIONS_PER_PAGE} سكشن في الصفحة`);
  const copy: SiteSection = { ...structuredClone(page.sections[index]), id: newId };
  page.sections.splice(index + 1, 0, copy);
  return { ok: true, value: { content: next, section: copy } };
}

export function removeSection(content: SiteContent, pageId: string, sectionId: string): OpResult<SiteContent> {
  const next = structuredClone(content);
  const { page, index } = locate(next, pageId, sectionId);
  if (!page || index < 0) return refuse(404, 'السكشن غير موجود');
  page.sections.splice(index, 1);
  return { ok: true, value: next };
}

// ---------------- Pages ----------------
export interface PagePatch {
  title?: string;
  nav_label?: string;
  slug?: string;
  show_in_nav?: boolean;
  visible?: boolean;
  seo_title?: string;
  seo_description?: string;
}

const LIMITS = { title: 60, nav_label: 30, seo_title: 70, seo_description: 160 } as const;

/** Reads the editable page fields; unknown keys are ignored. */
export function readPagePatch(raw: unknown): OpResult<PagePatch> {
  const body = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const patch: PagePatch = {};
  for (const key of ['title', 'nav_label', 'seo_title', 'seo_description'] as const) {
    if (!(key in body)) continue;
    if (typeof body[key] !== 'string') return refuse(400, 'قيمة غير صالحة', key);
    const value = (body[key] as string).replace(/\s+/g, ' ').trim();
    if (value.length > LIMITS[key]) return refuse(400, `أقصى طول ${LIMITS[key]} حرفًا`, key);
    if (key === 'title' && value.length < 2) return refuse(400, 'اكتب عنوان الصفحة', key);
    patch[key] = value;
  }
  if ('slug' in body) {
    if (typeof body.slug !== 'string') return refuse(400, 'قيمة غير صالحة', 'slug');
    patch.slug = normalizePageSlug(body.slug);
  }
  for (const key of ['show_in_nav', 'visible'] as const) {
    if (!(key in body)) continue;
    if (typeof body[key] !== 'boolean') return refuse(400, 'قيمة غير صالحة', key);
    patch[key] = body[key] as boolean;
  }
  return { ok: true, value: patch };
}

export function updatePage(content: SiteContent, pageId: string, patch: PagePatch): OpResult<SiteContent> {
  const next = structuredClone(content);
  const page = next.pages.find((p) => p.id === pageId);
  if (!page) return refuse(404, 'الصفحة غير موجودة');
  if (patch.slug !== undefined && patch.slug !== page.slug) {
    if (page.kind !== 'custom') return refuse(400, 'رابط الصفحات الأساسية ثابت', 'slug');
    const problem = pageSlugProblem(patch.slug, next.pages, page.id);
    if (problem) return refuse(400, problem, 'slug');
    page.slug = patch.slug;
  }
  if (patch.visible === false && page.kind === 'home') return refuse(400, 'لا يمكن إخفاء الصفحة الرئيسية', 'visible');
  if (patch.title !== undefined) page.title = patch.title;
  if (patch.nav_label !== undefined) page.nav_label = patch.nav_label;
  if (patch.show_in_nav !== undefined) page.show_in_nav = patch.show_in_nav;
  if (patch.visible !== undefined) page.visible = patch.visible;
  if (patch.seo_title !== undefined) page.seo_title = patch.seo_title;
  if (patch.seo_description !== undefined) page.seo_description = patch.seo_description;
  return { ok: true, value: next };
}

/** A custom page starts with a header and a text section, hidden from the menu until it is ready. */
export function addPage(content: SiteContent, input: { title: unknown; slug: unknown }, ids: { page: string; header: string; body: string }): OpResult<{ content: SiteContent; page: SitePage }> {
  const title = typeof input.title === 'string' ? input.title.replace(/\s+/g, ' ').trim() : '';
  if (title.length < 2 || title.length > LIMITS.title) return refuse(400, 'عنوان الصفحة من 2 إلى 60 حرفًا', 'title');
  const slug = typeof input.slug === 'string' ? normalizePageSlug(input.slug) : '';
  const problem = pageSlugProblem(slug, content.pages);
  if (problem) return refuse(400, problem, 'slug');
  if (content.pages.length >= MAX_PAGES) return refuse(400, `الحد الأقصى ${MAX_PAGES} صفحة`);
  const header = sectionSample('page_header');
  header.title = title;
  header.eyebrow = '';
  const page: SitePage = {
    id: ids.page,
    slug,
    kind: 'custom',
    title,
    nav_label: '',
    show_in_nav: false,
    visible: true,
    seo_title: '',
    seo_description: '',
    sections: [
      { id: ids.header, type: 'page_header', visible: true, data: header },
      { id: ids.body, type: 'rich_text', visible: true, data: sectionSample('rich_text') },
    ],
  };
  const next = structuredClone(content);
  next.pages.push(page);
  return { ok: true, value: { content: next, page } };
}

export function removePage(content: SiteContent, pageId: string): OpResult<SiteContent> {
  const page = content.pages.find((p) => p.id === pageId);
  if (!page) return refuse(404, 'الصفحة غير موجودة');
  if (page.kind !== 'custom') return refuse(400, 'الصفحات الأساسية لا تُحذف؛ يمكن إخفاؤها');
  const next = structuredClone(content);
  next.pages = next.pages.filter((p) => p.id !== pageId);
  return { ok: true, value: next };
}

/** `order` must list every page id once; the header menu follows this order. */
export function reorderPages(content: SiteContent, order: unknown): OpResult<SiteContent> {
  const ids = content.pages.map((p) => p.id);
  if (!Array.isArray(order) || order.length !== ids.length || new Set(order).size !== ids.length || !order.every((id) => typeof id === 'string' && ids.includes(id))) {
    return refuse(400, 'ترتيب غير صالح', 'order');
  }
  const next = structuredClone(content);
  next.pages = (order as string[]).map((id) => next.pages.find((p) => p.id === id) as SitePage);
  return { ok: true, value: next };
}

// ---------------- Reading ----------------
/** A page the public may see, by slug ('' = home). */
export function findPublicPage(content: SiteContent, slug: string): SitePage | null {
  return content.pages.find((p) => p.slug === slug && p.visible) ?? null;
}

export function navPages(content: SiteContent): SitePage[] {
  return content.pages.filter((p) => p.visible && p.show_in_nav && p.kind !== 'home');
}

export function pagePath(page: Pick<SitePage, 'slug'>): string {
  return page.slug ? `/${page.slug}` : '/';
}

/** What differs between two contents: page titles, plus the settings, for the publish summary. */
export function changedParts(before: SiteContent, after: SiteContent): string[] {
  const parts: string[] = [];
  if (JSON.stringify(before.settings) !== JSON.stringify(after.settings)) parts.push('الإعدادات العامة');
  for (const page of after.pages) {
    const old = before.pages.find((p) => p.id === page.id);
    if (!old || JSON.stringify(old) !== JSON.stringify(page)) parts.push(page.title);
  }
  for (const old of before.pages) if (!after.pages.some((p) => p.id === old.id)) parts.push(`${old.title} (محذوفة)`);
  if (parts.length === 0 && JSON.stringify(before.pages.map((p) => p.id)) !== JSON.stringify(after.pages.map((p) => p.id))) parts.push('ترتيب الصفحات');
  return parts;
}
