# Task for Kiro: Redesign the Vendor Landing Page (Content, Structure, and Color Contrast)

> Expanded task in Kiro's spec-driven format. Paste this whole file into a new conversation, or save it as `.kiro/specs/landing-page-redesign/requirements.md`.

## Context

The user shared a screenshot of the current public landing page (`/v/[slug]`, tested at `/v/fast-delivery`) and felt the design, colors, content, and section structure don't fully fit the product's actual business model. I benchmarked the current page against documented best practices from Uber, Lyft, DoorDash, and Instacart driver/courier recruitment landing pages (source: Instapage recruitment-landing-page case study, 2026) and found concrete, citable gaps — not a vague "needs a refresh." This task is about content and structure; it does not touch the payroll engine, the application form's validation logic, or the national ID verification logic.

### Current page structure (for reference — see `src/components/landing/LandingSections.tsx`)

`LandingHeader` (nav + CTA) → `LandingHero` (headline + stats + CTA) → earnings calculator section → `WhyJoinUs` → `HowItWorks` → application form section (`#apply`) → `FaqSection` → `LandingFooter`. Colors: brand color is `vendor.theme_color`, selectable from a fixed preset list in `src/lib/constants.ts` (`THEME_PRESETS = ['#FF5A1F', '#FF9900', '#2563EB', '#047857', '#7C3AED', '#0F766E']`).

---

## Requirement 1: Remove exit-creating navigation from the header

**WHEN** a visitor lands on `/v/[slug]` **THEN** the header (`LandingHeader` in `src/components/landing/LandingSections.tsx`) must be reduced to: the vendor's logo/name (unlinked, no exit), and exactly one primary CTA ("Apply Now" scrolling to `#apply`). The existing secondary links ("Track your application", "Courier login") must move out of the primary header into a small, visually de-emphasized sub-line or the footer — they currently compete with the main conversion goal.

**Citation (do not deviate without reason)**: documented analysis of Uber/Lyft/DoorDash recruitment pages explicitly flags hyperlinked logos and multiple nav links as conversion leaks: *"Remove hyperlinked logo: Creates easy exit before applying"*, *"Remove footer links: Too many exit opportunities at bottom of page"*, *"Keep the page focused on a single action: applying."* (Instapage, "5 Best Recruitment Landing Pages").

## Requirement 2: Add real social proof — currently completely absent

**WHEN** the hero or "Why Join Us" section is rendered **THEN** at least one of the following must be added, using real or realistically-seeded data from `src/lib/repository.ts` (mock mode) with a structure ready for real vendor-entered content later:

- 2-3 short courier testimonials (name, first name + initial for privacy, a short quote about earnings or flexibility, optionally a photo placeholder).
- A rating or "worked here X months" type stat, not just raw headcount.

**Why this is required, not optional**: the current page has zero testimonials and zero real quotes — only abstract numbers (zones, average per shift, active couriers). Documented best practice: *"Add social proof: Employee testimonials about earnings and flexibility... Even simple credibility markers can increase trust."* (Instapage). This directly conflicts with `WhyJoinUs`'s current content, which is generic claims with no voice behind them.

## Requirement 3: Fix the "5 active couriers" stat — small numbers backfire

**WHEN** `activeCouriers` (computed in `src/app/v/[slug]/page.tsx` from `getApplicantsByVendor`) is below a reasonable trust threshold (e.g. under 20) **THEN** this raw count must not be displayed as a standalone trust stat. Replace it with one of: (a) hide the stat entirely for small vendors, (b) show a different stat not sensitive to absolute scale (e.g. "accepting applications now", average response time, or number of active zones only), or (c) phrase it as growth ("growing every week") instead of a static small number.

**Design note**: this requires a small conditional in the hero/stats component, not a schema change — `activeCouriers` is already computed server-side in `VendorLandingPage`.

## Requirement 4: Reorganize section order and content to reflect the product's actual differentiator

**WHEN** the full page is composed **THEN** the section order and copy must be rewritten to foreground what is actually unique to this product, instead of generic claims ("flexible hours", "a dedicated supervisor", "a zone near you") that any competing DSP page could equally claim:

1. The detailed, transparent weekly payroll (daily order count, bonuses/tips breakdown per day — the same feature covered in the separate `salary-breakdown-view` task) must be mentioned explicitly in `WhyJoinUs` or a new dedicated section, with a concrete example number, not just "دخل مجزي" (rewarding income) as a vague adjective.
2. The courier portal PWA (installable, tracks weekly settlements, lets couriers manage optional service subscriptions) should get its own short section or a bullet in `WhyJoinUs` — this is a real differentiator not mentioned anywhere on the current page.
3. `HowItWorks`'s 4 steps should stay structurally but their copy must reference the actual onboarding flow already implemented (national ID + document upload + driving license + criminal record, per `src/lib/documents.ts`) instead of generic phrasing, since applicants will go through exactly that flow next.

**Design note**: this is a content/copy rewrite inside `LandingSections.tsx` and the vendor's `landing_content` data (if the `vendor-cms-and-rbac` task's Requirement A2 has been implemented — reuse that JSONB structure for the new copy; do not hardcode new text if the CMS task is already in progress, to avoid rework).

## Requirement 5: Strengthen the CTA button and hero color contrast

**WHEN** the hero and the primary "Apply Now" CTA are rendered against the vendor's brand color **THEN** verify and adjust where needed: a CTA button fill must maintain strong contrast against its surrounding background — not a brand-color-on-near-brand-color combination (e.g. an orange CTA on a cream/off-white hero background scores weaker than orange on white or on navy). Run an actual contrast check (WCAG AA, 4.5:1 minimum for text, 3:1 for large UI elements) for each of the 6 presets in `THEME_PRESETS` against the hero background and the body background, and adjust the hero background token (not the preset colors themselves, to preserve vendor branding) if any preset fails.

**Citation**: *"Stronger button color: Greenish-blue doesn't stand out; test orange or red"* — documented finding on Uber's own driver signup page, meaning even a well-known brand gets this wrong; verify ours explicitly rather than assuming the current orange preset is automatically high-contrast everywhere it's used.

## Requirement 6: Keep the national-ID justification visible, not buried in an accordion

**WHEN** the applicant reaches the national ID field in the application form (`ApplicationForm`, used in the `#apply` section) **THEN** a short one-line trust statement (e.g. "Used only to verify your identity and legal work eligibility — never shared") must appear directly next to or below the national ID input field itself, in addition to (not instead of) the existing FAQ entry about why the national ID is required. Currently this justification only exists buried inside the FAQ accordion, which most visitors never open before reaching the form.

---

## Mandatory constraints (from `.kiro/steering/`)

1. **RTL and Arabic throughout** — all new or rewritten copy must be in Arabic and tested in the project's RTL layout; do not introduce any LTR-only component.
2. **No changes to **`src/lib/payroll/engine.ts`**, **`src/lib/egypt/national-id.ts`**, or any validation/calculation logic** — this task is landing-page content and layout only.
3. **Respect **`vendor.theme_color`** as vendor-controlled branding** — Requirement 5's contrast fix must adjust surrounding tokens (background shades), not silently override a vendor's chosen brand color.
4. **If the **`vendor-cms-and-rbac`** task (Requirement A2, the **`landing_content`** JSONB column) is already implemented or in progress, reuse that data structure** for any new editable copy introduced here, instead of re-hardcoding text in `LandingSections.tsx` — check `.kiro/specs/vendor-cms-and-rbac/` before writing new hardcoded strings.
5. **No floating point anywhere relevant to money** — any earnings figure shown in the new social-proof or differentiator copy must be formatted via `src/lib/money.ts` (`formatPiasters`), consistent with the rest of the product.

## Out of scope

- A full visual redesign system / new design tokens beyond the specific contrast and layout fixes listed above — this task works within the existing Sekka Design System, it does not replace it.
- Building the testimonial content-management UI (who writes/approves testimonials) — for v1, seed 2-3 realistic placeholder testimonials; a management UI is a separate future task.
- A/B testing infrastructure — out of scope; this task ships one improved version, not a testing framework.

## Suggested steps for Kiro

1. Write `design.md`: the exact new section order, the WCAG contrast check results for all 6 `THEME_PRESETS`, and the specific copy changes for `WhyJoinUs`/`HowItWorks`.
2. Write `tasks.md` split into: (1) header/nav simplification, (2) social proof section, (3) stats conditional logic, (4) content rewrite for differentiators, (5) contrast fixes, (6) national-ID trust microcopy.
3. Deliver a visual before/after comparison (screenshot or local preview) before merging, since this task is primarily subjective/visual and benefits from a human sign-off step.

