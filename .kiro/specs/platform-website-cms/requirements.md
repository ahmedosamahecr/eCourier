# Requirements: Platform website and its CMS

## The request (owner's words, verbatim)

> كمل تطوير ادارة المنصة عايز يكون فية صفحة كاملة بتتحكم وتغير وتعدل في جميع محتوى الاندينج بيدج
> بتاعتنا وكمان يكون فية تحكم فى المحتوى لكل سيكشن فى اللاندينج بيدج.

Answers to the scoping questions:

1. Which page: **the platform's own website** (eCourier), not the delivery companies' `/v/[slug]` pages.
2. Scope: **a complete sales website with every section and the inner pages**, not only the current
   home page made editable.
3. Control per section: edit every text, button and link; show or hide any section; reorder
   sections; add, remove and reorder the items inside lists (cards, steps, questions). Also **upload
   and replace every image** the site shows, including **a logo for each of our client companies**.
4. Not answered, so the proposed defaults apply (stated to the owner before building):
   - Draft, preview, then publish, with a way back to an earlier version.
   - While the app runs on mock data, content and images are saved to local files in development
     (gitignored) so edits survive a server restart; a Supabase table and bucket come later.
   - Only `super_admin` edits; `support` reads. Publishing is recorded in the platform audit log.

## Acceptance criteria

- R1. The public website lives at the root: a home page and inner pages (features, pricing,
  customers, about, contact, FAQ, terms, privacy), with a shared header, announcement bar and footer.
  The old demo hub at `/` is replaced.
- R2. Every visible text, link and image on the website comes from content edited in `/admin`.
  Prices come from the plans catalogue, never retyped.
- R3. Each page is an ordered list of sections from a fixed library. In the editor the operator can
  add a section, edit it, hide or show it, move it up or down, duplicate it and delete it.
- R4. Lists inside sections (features, steps, logos, testimonials, questions, footer links, etc.)
  support add, edit, remove and reorder, within sensible limits.
- R5. Images: upload (JPEG, PNG or WebP), replace and remove, with alt text; client logos are a list
  of name, logo and optional link.
- R6. Pages: hide a page, choose which pages appear in the header menu and their order, edit the
  page title, slug and search-engine title and description; create and delete custom pages. The home
  page cannot be hidden or deleted; built-in pages can be hidden but not deleted.
- R7. Global settings: site name and logo, header buttons, announcement bar, footer columns and
  text, contact details, social links, default search-engine text and share image.
- R8. Changes go to a draft. The operator previews the draft (desktop and mobile widths), then
  publishes; the public site shows only published content. Discard the draft; restore an earlier
  published version into the draft.
- R9. The contact page has a request-a-demo form; submissions land in an inbox in `/admin` with a
  status. The form is rate-limited and validated.
- R10. Security: every `/api/admin/site*` route checks the operator's permission itself; links refuse
  `javascript:` and other unsafe schemes; text is rendered as text (no HTML injection); uploads go
  through the existing sniffing and metadata stripping; SVG is refused.
- R11. Arabic RTL throughout; checked visually at desktop and phone widths.
