# Task for Kiro: Vendor Landing Page Content Management + Role-Based Access Control (RBAC) for Supervisors

> This is an expanded task written in a format compatible with Kiro's spec-driven methodology. Paste this whole file into a new conversation with Kiro, or save it as `.kiro/specs/vendor-cms-and-rbac/requirements.md` and ask it to "implement these requirements, start with design.md".

## Context (why this task is necessary)

I reviewed the current codebase and found two real gaps:

1. **Vendor public landing page (**`/v/[slug]`**)**: the logo, company name, and the text of every section (hero, "Why Join Us", "How It Works", "FAQ") are **hardcoded** in `src/components/landing/LandingSections.tsx` — the only thing currently editable from `/dashboard/settings` is the **brand color only** (`ThemeColorPanel`). There is no UI to edit the logo, the name, any section's content, or to add/remove a section.
2. **Supervisor system (**`Supervisor`**)**: the current type in `src/types/index.ts` is:```ts export interface Supervisor { id: string; vendor_id: string; name: string; email?: string | null; phone: string; created_at: string; }

```**There

---

## Feature A: Vendor Landing Page Content Management (Vendor Landing CMS)

### Requirement A1: Edit logo and company name from the dashboard

**WHEN** the vendor opens the "Appearance" tab (`appearance`) in `/dashboard/settings` **THEN** they must see two fields to edit: (1) the logo (upload a new image or remove the current one, stored via `src/lib/storage.ts` the same way applicant documents are) and (2) the displayed company name (`company_name`). **AND WHEN** they save, **THEN** the logo and name must update immediately on `/v/[slug]` without a redeploy.

The `Vendor` type (`src/types/index.ts`) already has `logo_url` and `company_name` — what's needed is only the management UI + a logo-upload route, no schema change.

### Requirement A2: Turn section content from hardcoded into editable data

**WHEN** `/v/[slug]` is loaded **THEN** the text of the following sections must be read from the vendor's data instead of being hardcoded in `LandingSections.tsx`:

- Hero section (subtitle, description)
- "Why Join Us" section (`WhyJoinUs`) — an editable list of items
- "How It Works" section (`HowItWorks`) — editable steps (text of each step)
- "FAQ" section (`FaqSection`) — questions and answers that can be added/edited/removed

**Design note for Kiro**: add a new JSONB column in a migration (`supabase/migrations/0004_vendor_content.sql`) on the `vendors` table, suggested name `landing_content`, shaped like:

```json
{
  "hero": { "subtitle": "...", "description": "..." },
  "why_join_us": [{ "icon": "...", "title": "...", "description": "..." }],
  "how_it_works": [{ "step": 1, "title": "...", "description": "..." }],
  "faq": [{ "question": "...", "answer": "..." }]
}

```

Default values = the exact current hardcoded text (so no existing vendor breaks on migration — this is a "characterization" behavior that must be preserved; cross-check `.kiro/specs/production-guardrails/requirements.md` if a conflict is found).

### Requirement A3: Add and remove a whole section

**WHEN** the vendor requests adding a new section (e.g. "Courier Testimonials") or removing an existing one (except the Hero and the `#apply` section, which cannot be removed) **THEN** `landing_content` must provide a `sections_order: string[]` array defining the order and visibility of toggle-able sections, plus a UI in `/dashboard/settings` (a new "Page Content" tab, or an extension of the "appearance" tab) for reordering (drag & drop, using the same `@dnd-kit` library already used for the Kanban board) and enabling/disabling.

**Known_Weak_Behavior (state explicitly as a caveat, not a final decision)**: allowing a "free-text/custom HTML" section opens an XSS risk if input isn't sanitized. Any rich-text editor used must run a sanitization library (e.g. `DOMPurify`) before saving, or the custom section must be restricted to plain text fields (title/description) with no raw HTML.

### Requirement A4: Preview before publishing

**WHEN** the vendor edits any content **THEN** a "Preview" link must be available (partially exists already: `/v/${vendor.slug}` with `target="_blank"`) showing the current changes before confirming, with a clear distinction between "saved" and "unsaved preview" (same `dirty` pattern already used in the existing `CalculatorSettingsPanel` and `ThemeColorPanel`).

---

## Feature B: Custom Permissions for Supervisor Accounts (Role-Based Access Control)

### Requirement B1: Add a role field to the Supervisor model

**WHEN** a supervisor is created or edited **THEN** every `Supervisor` must carry a `role` field drawn from at least this predefined set:

- `accounts` — accounts manager (payroll, payout sheets, financial data)
- `activations` — activations manager (document review, activating/rejecting applicants)
- `recruiter` — new-courier registration manager (creating applications, managing the initial pipeline)
- `supervisor_full` — full access (the default for the vendor owner themself, or for a fully trusted supervisor)

**Design note**: add a new migration `supabase/migrations/0005_supervisor_roles.sql`:

```sql
ALTER TABLE supervisors
  ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'supervisor_full';
-- CHECK constraint enforcing only the allowed values
ALTER TABLE supervisors
  ADD CONSTRAINT supervisors_role_check
  CHECK (role IN ('accounts', 'activations', 'recruiter', 'supervisor_full'));

```

and update `src/types/index.ts`:

```ts
export type SupervisorRole = 'accounts' | 'activations' | 'recruiter' | 'supervisor_full';
export interface Supervisor {
  // ...existing fields
  role: SupervisorRole;
}

```

### Requirement B2: Actual supervisor login (this does not exist yet — important clarification)

**Critical note for Kiro before implementation**: there is currently no authentication system whatsoever for supervisor or vendor-owner accounts on `/dashboard` or `/admin` — this is explicitly listed under "Out of scope" in `.kiro/specs/production-guardrails/requirements.md` ("Authentication for staff, dashboard, and admin API routes... Task 5"). **Therefore this Requirement depends on a Supabase Auth integration (or a session mechanism similar to the existing courier portal's in **`src/lib/portal/session.ts`**) being implemented first, or as part of this same task.**

**WHEN** a supervisor attempts to log in with their own credentials (email + password, following the pattern of `src/lib/security/password.ts` already used for the courier portal) **THEN** a signed session must be created for them (using the same mechanism as `src/lib/portal/session.ts` and `src/lib/security/signing.ts`) carrying their `vendor_id` and `role`.

### Requirement B3: Enforce permissions on every Route Handler (not just the UI)

**Critical security note (see **`.kiro/steering/security.md`** and **`.kiro/steering/tech.md`**)**: Next.js 14.2.5 does not include the fix for [CVE-2025-29927](https://github.com/advisories/GHSA-f82v-jwr5-mffw), which lets a client bypass middleware entirely. **Therefore middleware alone must never be relied upon to enforce permissions.**

**WHEN** a request hits any of the following API routes (non-exhaustive list; must be fully enumerated during design):

- `/api/payroll/*`, `/api/payroll/weeks/*/payout-sheet` → `accounts`** or `supervisor_full` role only**
- `/api/applicants/[id]` (changing `status` to `activated`/`rejected`) → `activations`** or `supervisor_full` role only**
- `POST /api/applicants` (registering a new applicant from the dashboard, if a route distinct from the public application route exists) → `recruiter`** or `supervisor_full` role only**
- `/api/supervisors/*` (managing supervisor accounts themselves) → `supervisor_full`** role only** (a regular supervisor must not be able to create other supervisors)

**THEN** every Route Handler must independently verify the caller's role as extracted from the signed session (never from any value the client sends in the body/query), and return `403 Forbidden` (using the unified error-envelope format if the production-guardrails task has implemented one, otherwise a plain `{ error: "..." }`) when the role is insufficient.

### Requirement B4: Supervisor and role management UI

**WHEN** the vendor owner (`supervisor_full` role only) opens the "Team" tab (`team`) in `/dashboard/settings` **THEN** a role selector must be added when creating a new supervisor or editing an existing one, inside `SupervisorsManager` (the component already present in `src/components/dashboard/SettingsPanels.tsx`), in addition to a field to activate/deactivate the account (`is_active`) without permanently deleting it (soft-disable).

### Requirement B5: Hide unauthorized UI elements (UX improvement only, not a substitute for B3)

**WHEN** a supervisor logs in with a given role (e.g. `activations`) **THEN** UI links/buttons for functions they don't have permission for (e.g. the Payroll tab if their role is `recruiter` only) must be hidden — **this is a UX improvement only and must never be considered a security layer**; real security always comes from Requirement B3 at the Route Handler level.

---

## Mandatory implementation constraints (from `.kiro/steering/`)

1. **No floating point in any monetary amount** — any calculation tied to the `accounts` role must deal in integer piasters only (`src/lib/money.ts`).
2. **Never return sensitive data (**`password_hash`**, **`national_id`**, **`documents`**) in any API response** regardless of the caller's role, unless they hold a specific, actual permission for that exact data.
3. **All session secrets (signing keys) come from **`APP_SECRET`** via env vars only** — no hardcoded values in source.
4. **Do not assume an actual live Supabase connection exists** — implement changes compatible with the current `src/lib/repository.ts` layer (mock) first, while writing the SQL migrations ready for later activation.

## Out of scope (for this specific task)

- Full audit trail logging for every permission change — a possible separate future task.
- Fully custom roles builder — the four roles listed are fixed for this release.
- A full WYSIWYG editor for section content — simple text fields (title/description/items) are sufficient for this release.

## Suggested workflow for Kiro

1. Write a `design.md` covering: the new supervisor session architecture, the data schema (`landing_content` JSONB + `supervisors.role`), and a complete list of every Route Handler that needs permission enforcement.
2. Write a `tasks.md` split into two logical waves: (A) Landing-page CMS — fully independent, (B) Supervisor RBAC — depends on actual authentication existing first.
3. Start with wave (A) if you want a quick visible result, or with wave (B) if the security priority (controlling who sees payroll data) matters more right now.

