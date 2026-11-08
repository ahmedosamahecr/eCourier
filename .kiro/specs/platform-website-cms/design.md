# Design: Platform website and its CMS

Requirements: `requirements.md` (R1–R11). Builds on the platform console
(`.kiro/specs/platform-admin-panel/`): operator session, permissions, audit log, `ReasonDialog`,
table kit, and the upload pipeline in `src/lib/uploads/`.

## 1. Decisions

| # | Decision | Rejected alternative |
|---|---|---|
| D1 | The website is a route group `src/app/(site)/` at the root: `/` and `/<slug>` for every other page, with one layout (announcement bar, header, footer). It replaces the demo hub; demo links become ordinary editable content. | Keeping the demo hub at `/` and the site elsewhere. |
| D2 | All content is one JSON document, `SiteContent` = global settings + ordered pages; a page is an ordered list of sections from a fixed library of section types. | Free HTML or a block editor (unsafe, unbounded). |
| D3 | Schema-driven: each section type declares its fields once (`src/lib/site/schema.ts`). One generic validator and one generic admin editor read those schemas; each type has its own public renderer. Adding a type = a schema + a renderer. | A hand-written form per section. |
| D4 | The document has a `draft` and a `published` copy. Public pages read `published` only. Publishing copies the draft into `published` and into the version history (latest 20). Restore copies a version into the draft; discard resets the draft to `published`. | Every save going live. |
| D5 | Draft writes are operations on one page or section at a time, each carrying the draft `revision`; a stale revision answers 409, so two operators never silently overwrite each other. | Saving the whole document from the browser. |
| D6 | Storage in mock mode is a file store: `.data/site/content.json` (atomic write, in-process lock), `.data/site/media/<id>.<ext>`, `.data/site/leads.json`. `.data/` is gitignored. `supabase/migrations/0007_site_cms.sql` describes the later tables and the public bucket; it is not wired, like the other migrations. | Keeping content in memory (lost on every restart). |
| D7 | Images go through `processUploadedFile` (magic-byte sniffing, metadata stripping); JPEG, PNG or WebP only (no SVG: scripts), up to 5 MB. `GET /api/site/media/[id]` serves them publicly (marketing images are public), immutable cache, `nosniff`. An image value is `{ media_id, alt }`. | Signed links (pointless for public images). |
| D8 | Preview: `/admin/website/preview/[[...slug]]` (operator session) renders the draft with the public renderers; internal links stay inside the preview. The editor embeds it in an iframe with desktop and phone widths and reloads it after each save. | `draftMode()` on the public routes. |
| D9 | Permission `site.manage` (super_admin) for every write; reading the editor and the leads inbox needs `platform.view`, so `support` sees everything read-only. | A separate content-editor role (not asked for). |
| D10 | Audit events: `site.published` (with the note and the changed pages), `site.version_restored`, `site.draft_discarded`, `site.lead_updated`. Single draft edits are not audited (noise); the publish event is the record. Group `site` in the activity log. | Auditing every keystroke-level save. |
| D11 | Links accept internal paths (`/…`, `#…`), `https://`, `http://`, `mailto:` and `tel:`. Anything else (`javascript:`, `data:`) is refused by the validator. External links open in a new tab with `rel="noreferrer"`. | Trusting the editor. |
| D12 | Text is rendered as text. Long-form content (about, terms, privacy) uses a `rich_text` section with a tiny markup: blank line = paragraph, `## ` = heading, `- ` = bullet item, parsed into React elements (`src/lib/site/markup.ts`). | Markdown or HTML (needs sanitizing). |
| D13 | The pricing section reads the live, non-archived plans; content only holds titles, the default interval, the highlighted plan, the button and a note. | Prices typed into content. |
| D14 | Leads: the contact section posts to `POST /api/site/leads` (same origin, 5 per IP per hour, honeypot field, validated Egyptian mobile). Stored in the file store; inbox `/admin/website/leads` with status new / contacted / closed. | A form that only opens WhatsApp. |
| D15 | Pages: built-in pages (home, features, pricing, customers, about, contact, faq, terms, privacy) can be hidden but not deleted; home can be neither. Custom pages can be created and deleted. Slugs `^[a-z0-9-]{2,40}$`, unique, not reserved (`admin`, `dashboard`, `v`, `api`, `login`, …). | Fixed pages only. |
| D16 | SEO: per-page title and description through `generateMetadata`, defaults in settings, `sitemap.ts` from visible pages, `robots.ts` disallowing `/admin`, `/dashboard`, `/api`. | — |

## 2. Data model (`src/lib/site/types.ts`)

```ts
interface SiteImage { media_id: string | null; alt: string }
interface SiteLink { label: string; href: string }
interface SiteSection { id: string; type: SectionType; visible: boolean; data: Record<string, unknown> }
interface SitePage {
  id: string; slug: string;            // '' = home
  kind: 'home' | 'builtin' | 'custom';
  title: string; nav_label: string;
  show_in_nav: boolean; visible: boolean;
  seo_title: string; seo_description: string;
  sections: SiteSection[];
}
interface SiteContent { settings: Record<string, unknown>; pages: SitePage[] }
interface SiteDocument {
  draft: SiteContent; draft_revision: number; draft_updated_at: string; draft_updated_by: string | null;
  published: SiteContent; published_at: string; published_by: string | null;
  versions: { id: string; content: SiteContent; note: string | null; published_at: string; published_by: string | null }[];
}
```

Settings and section `data` are validated against their schema on every write, so the stored JSON
always matches the schema; renderers read it through typed accessors.

## 3. Field kinds (`src/lib/site/schema.ts`)

`text` (max length), `textarea` (max, rows), `link` (`SiteLink`), `image` (`SiteImage`), `toggle`,
`select` (fixed options), `icon` (from `SITE_ICONS`), `plan` (a plan code or empty), `list` (an item
schema, min and max items, an item label and a title field for the collapsed row).

## 4. Section library

| Type | Label | Fields (short) |
|---|---|---|
| `hero` | الواجهة الرئيسية | eyebrow, title, highlight, subtitle, primary and secondary buttons, visual (product preview or image), image, live numbers toggle and their 3 labels |
| `page_header` | رأس صفحة | eyebrow, title, subtitle |
| `logos` | شعارات العملاء | eyebrow, title, items: name, logo, link |
| `features` | المميزات | eyebrow, title, subtitle, columns, items: icon, title, description, link |
| `steps` | الخطوات | eyebrow, title, subtitle, style (light or dark), items: title, description |
| `showcase` | عرض المنتج | eyebrow, title, items: title, description, bullets, image, link |
| `stats` | أرقام | eyebrow, title, items: value, label |
| `pricing` | الأسعار | eyebrow, title, subtitle, default interval, highlighted plan, button, note |
| `testimonials` | آراء العملاء | eyebrow, title, items: quote, name, role, company, photo |
| `faq` | الأسئلة الشائعة | eyebrow, title, items: question, answer |
| `cta` | دعوة لاتخاذ إجراء | title, subtitle, primary and secondary buttons, style (brand or navy) |
| `contact` | تواصل وطلب عرض | eyebrow, title, subtitle, form toggle, form title, success message, details toggle |
| `rich_text` | نص طويل | title, body (markup) |
| `image_text` | صورة ونص | eyebrow, title, body, image, image side, button |

Global settings schema: brand (site name, tagline, logo), header buttons (primary, secondary),
announcement (visible, text, link), footer (about, columns of links, copyright), contact (phone,
WhatsApp, email, address, hours), social links, SEO defaults (title, description, share image).

## 5. Modules

| Path | Role |
|---|---|
| `src/lib/site/types.ts`, `schema.ts`, `validate.ts`, `links.ts`, `markup.ts`, `operations.ts`, `seed.ts` | Pure, unit-tested in `src/lib/site/__tests__/` |
| `src/lib/site/store.ts` | File store with an in-process lock and a `globalThis` cache; seeds on first read |
| `src/lib/site/media.ts`, `leads.ts` | Image files and the leads list |
| `src/lib/site/service.ts` | Revision checks, publish, restore, discard, lead status, audit events |
| `src/lib/site/public.ts` | `getPublishedSite()` (React `cache`), page lookup by slug, live numbers |
| `src/components/site/` | `SiteHeader`, `SiteFooter`, `AnnouncementBar`, `SiteSections` (one renderer per type), `SiteLink` |
| `src/app/(site)/layout.tsx`, `page.tsx`, `[slug]/page.tsx`, `src/app/sitemap.ts`, `robots.ts` | Public site |
| `src/app/api/site/media/[id]`, `src/app/api/site/leads` | Public routes |
| `src/app/api/admin/site/**` | Editor routes (below) |
| `src/app/admin/(console)/website/page.tsx`, `website/leads/page.tsx` | Editor and inbox |
| `src/app/admin/(preview)/website/preview/[[...slug]]/page.tsx` | Draft preview |
| `src/components/admin/site/` | `SiteEditor`, `FieldsEditor`, `ImageField`, `SectionLibrary`, `VersionsSheet`, `LeadsTable` |

## 6. Editor routes (`/api/admin/site`)

| Method and path | Body | Permission |
|---|---|---|
| `GET /api/admin/site` | — | `platform.view` |
| `PUT /api/admin/site/settings` | `{ settings, revision }` | `site.manage` |
| `POST /api/admin/site/pages` | `{ title, slug, revision }` | `site.manage` |
| `PATCH /api/admin/site/pages/[pageId]` | `{ title?, nav_label?, slug?, show_in_nav?, visible?, seo_title?, seo_description?, revision }` | `site.manage` |
| `DELETE /api/admin/site/pages/[pageId]` | `{ revision }` | `site.manage` |
| `POST /api/admin/site/pages/reorder` | `{ order, revision }` | `site.manage` |
| `POST /api/admin/site/pages/[pageId]/sections` | `{ type, revision }` | `site.manage` |
| `PUT /api/admin/site/pages/[pageId]/sections/[sectionId]` | `{ data?, visible?, revision }` | `site.manage` |
| `POST /api/admin/site/pages/[pageId]/sections/[sectionId]` | `{ action: up, down, duplicate, revision }` | `site.manage` |
| `DELETE /api/admin/site/pages/[pageId]/sections/[sectionId]` | `{ revision }` | `site.manage` |
| `POST /api/admin/site/publish` | `{ note?, revision }` | `site.manage` |
| `POST /api/admin/site/discard` | `{ revision }` | `site.manage` |
| `POST /api/admin/site/versions/[versionId]/restore` | `{ revision }` | `site.manage` |
| `POST /api/admin/site/media` | multipart `file` | `site.manage` |
| `GET /api/admin/site/leads`, `PATCH /api/admin/site/leads/[id]` | `{ status }` | `platform.view`, `site.manage` |

Every write answers `{ draft_revision, … }`; a validation failure answers 400 with `field` as a
path (`sections.2.items.0.title`) and `errors` as a path → message map for the editor.

## 7. Testing

- Unit: schema validation (every field kind, limits, unsafe links), operations (add, move,
  duplicate, delete, page rules), markup parsing, slug rules, seed validity (the seed passes its own
  schema), lead input.
- `scripts/smoke-site.mjs`: public pages render published content; a draft edit is invisible until
  publish; preview needs an operator; 409 on a stale revision; support gets 403 on writes; media
  upload and serving; unsafe link refused; lead submission and rate limit; audit events.
- Headless Edge: the editor end to end (edit a section, reorder, hide, upload an image, publish) and
  the public pages at 1440 and 390 px, RTL, no horizontal overflow.

## 8. Implementation notes (as built)

- **Modules:** there is no `leads.ts`; requests are stored by `store.ts` (`readLeads`, `saveLeads`)
  and handled by `service.ts` (`addLead`, `updateLeadStatus`). `public.ts` exports
  `getPublishedContent()`, `getDraftContent()`, `renderContextFor()`, `pageMetadata()`,
  `getPublicPlans()` and `getLiveData()`. Two more pure modules serve the renderers: `read.ts`
  (typed field readers) and `render.ts` (`SiteRenderContext`, `resolveSiteHref`).
- **Renderers** (`src/components/site/`): `sections.tsx` (`SitePageView`, one renderer per type; each
  section is wrapped in `div id={section.id}` so `#anchor` links can target it), `SiteFrame.tsx`
  (announcement bar, header, footer), `SiteHeader.tsx` (menu and phone menu), `PricingPlans.tsx`,
  `ContactForm.tsx`, `ProductPreview.tsx`, `primitives.tsx`.
- **Editor** (`src/components/admin/site/`): `SiteEditor.tsx` (status bar, pages panel, publish,
  discard, versions, new page, stale-revision alert), `PageEditor.tsx` (section list and library,
  section sheet, page settings, `PreviewFrame`), `FieldsEditor.tsx` (every field kind, including
  image, icon and list), `SettingsEditor.tsx`, `LeadsTable.tsx`, `PreviewBanner.tsx`, `api.ts`.
- **Preview route group:** the preview lives in `app/admin/(preview)/`, outside `(console)`, so it
  shows the public frame without the console sidebar. The editor frames it with `?embed=1`, and
  `PreviewBanner` hides itself when framed. Links to the website's own pages are rewritten under
  `/admin/website/preview` (`resolveSiteHref`), so browsing the preview never reaches the live site.
- **Device widths:** the frame renders at the device's real width (desktop 1280, tablet 820, phone
  390 px) and a CSS transform scales it to the editor column, so "desktop" shows the desktop layout.
- **Ordering:** pages, sections and list items move with up and down arrows; there is no drag and
  drop.
- **What changed:** `editorState` adds `changed_parts` (`changedParts()` in `operations.ts`): the
  titles of the pages whose draft differs from the live content, «الإعدادات العامة», deleted pages,
  or «ترتيب الصفحات». The status bar and the publish dialog list them.
- **URL state:** `?page=<pageId>|__settings&tab=sections|settings|preview`, written with
  `window.history.replaceState` (synced with `useSearchParams` since Next 14.1), so switching pages
  and tabs needs no server render.
- **Phone layout:** below `lg` a page picker replaces the pages panel at the top, the panel moves
  under the editor, and a section row's actions wrap under its title.
- **Restore:** the live version has no restore button; discard covers it. Restore is a reversible
  confirmation (primary tone); deleting a section or a page warns that only a discard brings it back.
- **Times:** relative times in server-rendered client components go through `ClientTime`, which
  fills them in after mount; the server's clock and time zone differ from the browser's.
- **Verification:** unit 142/142, `smoke-site` 84/84, `smoke-admin` 146/146, `smoke-rbac` 104/104,
  a headless Edge pass of the editor (73 checks at 1440, 1100 and 390 px, including support's
  read-only view) and of the public site, and an isolated production build.
