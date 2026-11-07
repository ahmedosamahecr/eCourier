# Requirements: Platform Super-Admin Panel (`/admin`)

> Source brief as supplied by the product owner, kept verbatim below the line. `design.md` in this
> folder turns it into an implementable design; `tasks.md` orders the work. Where the design departs
> from or narrows the brief, it says so in its "Decisions and departures" section (§1).
>
> A few code spans lost their separators when the brief was pasted. The design reads them as:
> `Supervisor` / `SupervisorRole`; `accounts | activations | recruiter | supervisor_full`;
> `vendorThemeStyle` / `THEME_PRESETS`; `Plan` / `Entitlement` / `Coupon`; and, in the scope
> clarification, "`/dashboard` (already exists, already being extended by
> `.kiro/specs/vendor-cms-and-rbac/`)" and "`/admin` (currently a single thin page,
> `src/app/admin/page.tsx`, listing vendors/payments/applicants with no auth)".

---

# Task for Kiro: Platform Super-Admin Panel — Multi-Tenant SaaS Operations Console

> Expanded, highly detailed task in Kiro's spec-driven format. Paste this whole file into a new conversation, or save it as `.kiro/specs/platform-admin-panel/requirements.md`. This is the single biggest and most structurally important spec in this project so far — it defines the control plane for the entire SaaS business, not for any individual delivery company (vendor).

## Critical scope clarification — read this before anything else

This project currently has **two separate admin surfaces that must never be confused**:

1. `/dashboard`** (already exists, already being extended by *`.kiro/specs/vendor-cms-and-rbac/`**)** — this is a *vendor's own team* back office: one delivery company managing its own couriers, payroll, projects, zones, landing-page content, and its own staff `accountsactivationsrecruitersupervisor_full` roles, see `src/lib/staff/permissions.ts`). **Do not touch, duplicate, or re-architect this surface.**

2. `/admin`** (currently a single thin page, *`src/app/admin/page.tsx`**, listing vendors/payments/applicants with no auth)** — this is **our own platform operator panel**: the people who run the SaaS business itself and manage all the vendor companies (tenants) subscribed to the platform. **This spec is entirely about building this second surface out properly.** This is the GoHighLevel/Vendasta-style "agency/partner center," not a tenant's own dashboard.

Every requirement below is about `/admin` (the platform operator side) exclusively. If any requirement would naturally belong inside a vendor's own `/dashboard` instead, flag it instead of building it here.

## Competitive and architectural reference (researched, not guessed)

Benchmark this design against documented patterns from real multi-tenant SaaS platforms:

- **GoHighLevel's Agency Dashboard**: manages sub-accounts (tenants) at scale, with whitelabel branding per sub-account (custom logo, domain, colors), bulk actions and advanced filtering on the sub-accounts list, and a dual-tier theme system for different plan levels.

- **Vendasta's Partner Center**: a single control center for managing client accounts, team members with role-based permissions, billing operations (payment methods, financial reporting), and platform-wide settings (branding, market configuration, client-experience appearance) — explicitly separated from the "Vendor Center" (product/catalog management) and the end-client's own portal.

- **The entitlements/feature-gating pattern** (documented widely across SaaS billing tooling in 2026, e.g. Stigg, Schematic, Reflag): plans grant *capabilities*, capabilities gate *features*, and the plan→capability mapping lives in configuration data, not scattered in code — so pricing and packaging can change without a code deploy. Build the "open/close features per client based on plan" requirement using this pattern, not ad-hoc boolean flags per client.

- **Multi-tenant onboarding best practice** (AWS Well-Architected SaaS Lens, and 2026 SaaS onboarding literature): tenant onboarding should be a single orchestrated workflow/wizard, not a set of disconnected forms, taking a tenant from "provisioned" to "active."

## What exists today vs. what this task adds

**Existing and must be reused/extended, not rebuilt:**

- `Vendor` type `src/types/index.ts`): already has `subscription_status` `trial | active | expired | suspended`), `trial_ends_at`, `subscription_ends_at`, `theme_color`, `logo_url`, `calculator_settings`. This task extends this record with plan/billing fields — it does not replace it.

- `src/app/admin/page.tsx` + `AdminView`: currently a read-only list of vendors/payments/applicant counts, no authentication. This becomes the seed of the new platform panel's "Tenants" section, not a separate thing.

- `SuperAdmin` type already exists in `src/types/index.ts` `id`, `email`, `created_at`) but has no password/session/role mechanism yet — this task must build that out (see Requirement 1).

- The `vendor-cms-and-rbac` spec is already building per-vendor staff roles and landing-page content editing *inside* `/dashboard`. This task's "manage a vendor's staff" and "manage a vendor's landing content" capabilities (Requirements 8 and 9 below) are the **platform operator's read/override view into that same data** — reuse the same `landing_content` JSONB structure and the same `SupervisorSupervisorRole` types; do not create parallel schemas.

**New in this task — the full *`/admin`** platform console, specifically:**

---

## Requirement 1: Platform operator authentication and roles

**WHEN** a platform team member needs to access `/admin` **THEN** a real authentication system must exist for `SuperAdmin` accounts: email + password (same `scrypt`-based hashing pattern as `src/lib/security/password.ts`), a signed session cookie (same mechanism as `src/lib/portal/session.ts` and `src/lib/security/signing.ts`, HttpOnly, signed with `APP_SECRET`), and a login page at `/admin/login`. **AND** platform operators themselves must have roles distinct from vendor staff roles — at minimum: `super_admin` (full access, including managing other platform operators and billing config) and `support` (can view tenants, applicants, and payroll for support purposes, but cannot change plans, billing, or feature flags). Every `/admin` API route must check this role server-side, never trust the client — same CVE-2025-29927 middleware caveat as the rest of the project `.kiro/steering/security.md`) applies here identically.

## Requirement 2: Platform overview / command-center home page

**WHEN** a platform operator opens `/admin` **THEN** the landing page of the panel must be a command-center overview, not a bare table — surfacing at minimum: total active tenants, tenants by subscription status (trial/active/expired/suspended) as a breakdown, tenants expiring/trialing-out in the next 7 days (an actionable queue, not just a stat), total applicants and couriers platform-wide, and recent platform-level activity (new tenant signups, plan changes, payment events). This page's job is "what needs my attention today," modeled on the command-center pattern used by GoHighLevel's and Vendasta's agency home dashboards.

## Requirement 3: Tenants (vendors) list and detail — the core management surface

**WHEN** a platform operator opens the Tenants section **THEN**:

1. The list view must support the scale patterns documented for GoHighLevel's sub-accounts list: search by company name/slug/email, filter by subscription status and by plan, sort by signup date / trial-end date / MRR-equivalent, and bulk actions (e.g. bulk-extend trial, bulk-suspend).

2. Each tenant's detail page must be a single operator view combining: the vendor's own profile (company name, owner, email, phone, slug, logo, theme color — read access into the same fields `/dashboard/settings` edits), their current plan and billing status, their staff roster (read access into the `Supervisor` records the `vendor-cms-and-rbac` spec is building, with the ability for a `super_admin` to reset a vendor owner's password or deactivate a compromised account — but not to create new staff members on their behalf, which stays a vendor-side action), key usage metrics (active couriers, applicants this month, payroll volume), and an activity/audit log of platform-level actions taken on this tenant (plan changes, suspensions, manual overrides).

3. From this detail page, the operator must be able to: change the tenant's plan, extend or end a trial, suspend/reactivate the tenant, impersonate-view the tenant's own dashboard for support purposes (clearly marked as an impersonation session, logged), and edit the tenant's logo/company name/slug directly (platform-level override of what `/dashboard/settings` normally lets the vendor edit themselves — useful for support cases where the vendor is locked out or needs urgent correction).

## Requirement 4: New tenant creation / onboarding workflow

**WHEN** a platform operator (or an automated signup flow, out of scope for now but the data model must support it later) provisions a new tenant **THEN** this must be a single guided, multi-step workflow (not a scattered set of unrelated forms), following the "provisioned → active" onboarding pattern: Step 1 — company profile (name, owner, email, phone, slug uniqueness check); Step 2 — plan selection (see Requirement 5); Step 3 — initial branding (logo upload, theme color, using the existing `vendorThemeStyleTHEME_PRESETS` mechanism in `src/lib/constants.ts` and `src/lib/utils.ts`); Step 4 — initial feature flags/entitlements derived automatically from the chosen plan (editable before confirming, see Requirement 6); Step 5 — review and create, which provisions the vendor record, an initial trial or active subscription period, and the vendor owner's first staff account `supervisor_full`, `is_owner: true`, matching the existing `Supervisor` model) with a way to deliver them their first-login credentials.

## Requirement 5: Plans (packages/baaqat) management

**WHEN** a platform operator manages the pricing plans tenants subscribe to **THEN** a dedicated Plans section must exist, fully separate from any individual tenant, where the operator can: create/edit/archive a plan (name, price, billing interval — monthly/annual, currency — EGP primary), and assign a fixed, visible-in-the-UI set of entitlements/limits to each plan (e.g. max active couriers, max staff accounts, max service zones, whether the landing-page CMS section is enabled, whether advanced payroll exports are enabled) — building directly on the entitlements pattern referenced above: **the plan defines a bundle of capabilities; a tenant's active plan determines its current entitlements; the UI must let an operator see, for any plan, exactly what it unlocks, in one screen, as a checklist/table — not scattered across code.** Plans must support at least two billing intervals (monthly and annual) with annual carrying a visibly different price, matching the common SaaS subscription pattern.

## Requirement 6: Per-tenant feature flags / entitlement overrides

**WHEN** a platform operator needs to grant or revoke a specific capability for one tenant outside of what their plan normally includes (e.g. a trial extension perk, a manually negotiated deal, a temporary feature trial) **THEN** a per-tenant entitlement override screen must exist, showing every capability from Requirement 5's entitlement catalogue with three states per capability: inherited-from-plan (default), manually-enabled (override on), manually-disabled (override off) — mirroring the standard SaaS feature-gating UI pattern (plan grants the baseline, per-account overrides sit on top, and the effective/resolved entitlement is always visible, not just the override). The resolved effective entitlement (plan default, modified by any override) is what the vendor's own `/dashboard` must check at runtime — this requirement defines the **data model and admin UI** for that; wiring every `/dashboard` feature to actually check it is a larger follow-up and may be split into a separate task, but the entitlement data model itself must be designed to support that check now.

## Requirement 7: Subscription lifecycle, trial countdown, and billing operations

**WHEN** a tenant's subscription status needs to be tracked and acted on over time **THEN** the platform panel must show, per tenant and in aggregate: trial countdown (days remaining, with the 7-day queue from Requirement 2), renewal/expiry dates, and a manual billing-operations screen — mark a payment received, record a payment failure, manually extend/shorten a subscription period, and view a full payment history per tenant (building on the existing `PaymentLog` type in `src/types/index.ts` — extend it with a `plan_id` reference rather than replacing it). **A real payment gateway integration (Paymob, Stripe, Fawry, etc.) is explicitly out of scope for this task** — build the admin UI and data model so that a future integration task can slot in a webhook/automated flow without changing this screen's shape.

## Requirement 8: Coupons and discounts

**WHEN** a platform operator creates promotional offers **THEN** a Coupons section must exist supporting the documented coupon-system essentials: a unique code, discount type (percentage or fixed amount), applicable plan(s) (a coupon can be plan-specific or platform-wide), validity window (start/end date), usage limits (total redemptions, and optionally one-per-tenant), and a live usage/redemption count per coupon (how many times used, by which tenants) — mirroring the real-time usage statistics pattern from standard coupon-admin CRUD systems. Support an annual-subscription-specific discount case explicitly, since Requirement 5 already distinguishes monthly vs. annual billing.

## Requirement 9: Platform-level view into each vendor's landing-page content

**WHEN** a platform operator needs to review or correct a tenant's public landing page content **THEN** the panel must expose a read view (and an emergency-override edit capability, clearly logged, for `super_admin` only) into the same `landing_content` JSONB structure the `vendor-cms-and-rbac` spec is adding to `/dashboard/settings` for vendors to self-edit. **Do not build a second, separate content model** — this is an operator-side window into the same data, for support/quality-control purposes (e.g. catching an inappropriate section before it goes live, or fixing it when a vendor owner is unavailable).

## Requirement 10: Platform-level staff/team directory across all tenants

**WHEN** a platform operator needs to see all staff across every tenant (e.g. to investigate a support ticket, or to audit role distribution) **THEN** a cross-tenant staff directory must exist, read-only except for the emergency actions already described in Requirement 3.3 (reset password, deactivate) — listing every `Supervisor` record across all vendors with its `role`, `is_active`, `is_owner`, and which tenant it belongs to, searchable and filterable by tenant and by role.

---

## Design and implementation quality bar

1. **This is an internal operations tool, not a marketing surface** — prioritize information density, fast scanning, keyboard-friendly tables, and consistent data-table patterns (search, filter, sort, bulk-select) across every list screen (Tenants, Plans, Coupons, Staff Directory), rather than a unique bespoke layout per section.

2. **Reuse the existing Sekka Design System components** `src/components/ui/`) and the project's existing dashboard patterns `PageHeader`, `SegmentedControl`, `Card`, `ConfirmDialog`, the toast system) — this is an extension of the same design language already used in `/dashboard`, not a new visual system. Do not introduce new colors, typography, or component primitives.

3. **RTL and Arabic throughout**, consistent with the rest of the project.

4. **Every destructive or high-impact action** (suspend a tenant, delete a plan in use, grant an entitlement override, impersonate a tenant) must go through the existing `ConfirmDialog` pattern and be written to the audit log described in Requirement 3.2 — no silent high-impact mutations.

5. **No floating point for any money figure** — plan prices, coupon discounts, and payment amounts must use the same integer-piaster convention as `src/lib/money.ts` throughout; do not introduce a second money representation for billing.

## Mandatory constraints (from `.kiro/steering/`)

1. Do not modify `/dashboard`, the vendor-side `SupervisorSupervisorRole` model, or the `vendor-cms-and-rbac` spec's work-in-progress — only read from or extend it per Requirements 3, 9, and 10.

2. Next.js 14.2.5 predates the CVE-2025-29927 middleware bypass fix — every `/admin` API route must independently verify the `SuperAdmin` session and role, never rely on middleware alone.

3. Do not assume a live payment gateway or a live Supabase connection exists — build against the current mock `src/lib/repository.ts` layer first, with migrations written and ready, exactly as the rest of this project does.

4. All new sensitive fields (plan pricing config, coupon codes, billing records) follow the same secrets/env-var discipline already established — no hardcoded credentials anywhere in this feature.

## Explicitly out of scope for this task

- A live payment gateway integration (Paymob/Stripe/Fawry webhook processing) — Requirement 7 prepares the data model only.

- Wiring every individual `/dashboard` feature to check the Requirement 6 entitlement model at runtime — this task defines the admin UI and data model; enforcing it everywhere is a follow-up.

- A public-facing self-service signup flow for new tenants (the onboarding wizard in Requirement 4 is operator-run, not self-serve, in this version).

- Automated dunning / payment-retry logic.

## Suggested steps for Kiro

1. Write `design.md` first: the full `SuperAdmin` auth/session design, the `PlanEntitlementCoupon` data models and their migrations, the exact `/admin` route and navigation structure (sections: Overview, Tenants, Plans, Coupons, Staff Directory, Settings), and how Requirement 6's override resolution logic will be exposed as a reusable function other tasks can call later.

2. Write `tasks.md` ordered roughly as: (1) SuperAdmin auth, (2) Tenants list/detail (extends existing `AdminView`), (3) Plans, (4) per-tenant entitlement overrides, (5) Coupons, (6) onboarding wizard, (7) billing-operations screen, (8) cross-tenant staff directory and landing-content override view, (9) overview/command-center page last, once the underlying data from the other sections exists to populate it meaningfully.

3. Confirm with the user before writing any migration that changes the existing `Vendor` or `PaymentLog` types, since other in-progress specs `vendor-cms-and-rbac`, `production-guardrails`) already depend on their current shape.
