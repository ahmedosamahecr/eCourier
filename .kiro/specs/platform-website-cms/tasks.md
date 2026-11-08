# Tasks: Platform website and its CMS

Design: `design.md`. Commit after each task once tsc, lint and the tests pass.

- [x] W1. Pure core (`src/lib/site/`): types, field kinds and the section library schema, validator,
  link rules, markup parser, operations on pages and sections, the seed content (every page filled,
  Arabic), unit tests (the seed must pass its own schema). Add the test glob to `test:payroll`.
  - commit: `feat(site): content model, section schemas, validation and seed`
- [x] W2. Storage and API: `.data/` file store with lock and cache, media files, leads, the service
  (revision checks, publish, restore, discard), permission `site.manage`, audit actions and the
  `site` group, the editor routes, `GET /api/site/media/[id]`, `POST /api/site/leads`,
  `0007_site_cms.sql`, `.gitignore`.
  - commit: `feat(site): content store, media, leads and editor API`
- [x] W3. Public website: `(site)` layout with announcement bar, header (mobile menu) and footer,
  one renderer per section type, `/` and `/[slug]`, metadata, sitemap and robots. Remove the demo
  hub at `src/app/page.tsx`.
  - commit: `feat(site): public marketing website rendered from published content`
- [x] W4. Editor in `/admin/website`: pages panel, page settings, sections list with the library,
  the schema-driven field editor (lists, links, images, icons, plans), global settings, preview
  iframe with desktop and phone widths, publish, discard, versions, leads inbox, sidebar entry.
  - commit: `feat(admin): website editor with draft, preview and publish`
- [x] W5. Verification and docs: `scripts/smoke-site.mjs`, headless Edge pass of the editor and the
  site, isolated production build, README and steering updates.
  - commit: `test(site): smoke test` and `docs(site): website CMS`

Implementation notes and the verification numbers are in `design.md` §8.

## Follow-ups (not in this spec)

- Notify the team of a new contact request (e-mail or WhatsApp).
- Wire the Supabase tables and the public bucket from `0007_site_cms.sql`.
- Replace the sample seed content (testimonials, numbers, contact details, terms, privacy).
