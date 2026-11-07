# Screens: Platform Super-Admin Panel (`/admin`)

> The owner's page-by-page description, kept verbatim. Where it differs from `design.md`, **this file
> wins**: the tenant detail is one scrollable page with sections (not tabs), the login is a bare
> centered card, and the entitlement overrides are a focused screen reached from the tenant detail.

---

🔐 1. Login Page (/admin/login)
Layout: A centered, minimal card on a plain background — no sidebar, no nav. Just a logo mark, "Platform Admin" label, email field, password field, and a submit button.

How it works: Independent auth system from vendor/courier accounts. Credentials are checked against SuperAdmin records (scrypt-hashed passwords, same pattern as src/lib/security/password.ts). On success, a signed, HttpOnly session cookie is issued (same signing mechanism as src/lib/security/signing.ts). Two roles exist:

super_admin — full read/write access everywhere, including billing config and other operator accounts.
support — read-only across tenants/applicants/payroll; cannot change plans, billing, coupons, or entitlements. Useful for a support team member who needs visibility without mutation risk.
Every /admin API route re-checks this role server-side on each request — never trusts a client-side flag, because Next.js 14.2.5's middleware can be bypassed (CVE-2025-29927).

🏠 2. Overview / Command Center (/admin)
Layout: A grid of stat cards at the top, followed by an actionable "needs attention" list, followed by a recent-activity feed. This is the landing page after login — designed to answer "what do I need to do today," not just display numbers.

Content and features:

Stat cards: total active tenants, tenant count broken down by subscription status (trial / active / expired / suspended) — likely as a small horizontal bar or four color-coded tiles.
Attention queue: a sortable list of tenants whose trial or subscription ends within 7 days — each row clickable straight into that tenant's detail page. This is the single most operationally important widget on this page; it turns "churn risk" from something you'd have to dig for into something presented to you daily.
Platform-wide totals: total applicants and total active couriers across every tenant combined — gives a sense of overall platform health/scale at a glance.
Recent activity feed: a reverse-chronological list of platform-level events — new tenant signups, plan changes, suspensions, payments recorded. Each entry links to the relevant tenant.

🏢 3. Tenants — List View
Layout: A full-width data table, the densest screen in the panel by design (this is an ops tool, not a marketing page).

Columns/content: company name + logo thumbnail, slug, subscription status (color-coded badge), current plan name, trial/renewal date, active courier count, signup date.

Features:

Search by company name, slug, or email.
Filters by subscription status and by plan (dropdown/multi-select).
Sort by signup date, trial-end date, or an MRR-equivalent (monthly value based on plan).
Bulk actions via row checkboxes — e.g. bulk-extend trial by N days, bulk-suspend. A confirmation dialog always appears before a bulk mutation runs (no silent bulk changes).
Clicking a row opens that tenant's detail page.

🏢 3b. Tenant Detail Page
Layout: A single scrollable profile page with distinct sections (not tabs spread across multiple page loads) — this is deliberately a "one view has everything" design so a support agent doesn't have to hunt across pages mid-call.

Sections and content:

Profile header: logo, company name, owner name, email, phone, slug, with an inline "edit" affordance for super_admin only — a platform-level override of what the vendor normally edits in their own /dashboard/settings (useful when a vendor is locked out or needs an urgent fix).
Plan & billing status block: current plan name, price, billing interval, next renewal date, a "Change plan" button that opens a plan picker.
Staff roster (read-only): a mini-table of this vendor's own Supervisor records — name, role (accounts/activations/recruiter/supervisor_full), active/inactive status. Two emergency actions available here: reset a staff member's password, or deactivate their account — but not creating new staff, which stays the vendor's own action inside their /dashboard.
Usage metrics: small stat tiles — active couriers, applicants this month, payroll volume processed.
Audit log: a timestamped list of every platform-level action taken on this specific tenant (plan changes, suspensions, overrides, impersonation sessions) — who did it, when, and what changed.
Actions available from this page:

Change plan
Extend/end trial
Suspend / reactivate tenant
"View as tenant" (impersonation) — opens the vendor's own /dashboard in a session that is visually marked (e.g. a persistent banner: "You are viewing as [Company Name] — Admin Session") and is fully logged in the audit trail. This exists purely for support troubleshooting.
Edit logo/name/slug directly (emergency override)

🧙 4. New Tenant Onboarding Wizard
Layout: A classic multi-step wizard UI — a progress indicator across the top (Step 1 of 5, etc.), one focused step per screen, "Back"/"Next" navigation, and a final review screen before committing anything to the database.

The 5 steps:

Company profile — name, owner name, email, phone, and a slug field with live uniqueness checking (so the operator sees immediately if a URL slug is taken).
Plan selection — a card-based picker showing each available plan's name, price, and billing interval, so the operator picks the right starting plan visually rather than from a dropdown.
Initial branding — logo upload and a theme-color picker, reusing the existing THEME_PRESETS/vendorThemeStyle mechanism already in the codebase, so the new tenant's landing page looks correct from minute one.
Entitlements review — the system auto-populates the feature/limit list based on the plan chosen in Step 2, shown as an editable checklist, so the operator can grant an extra perk before even finishing setup (e.g. "give them one extra service zone as a welcome bonus").
Review & create — a read-only summary of everything entered in Steps 1–4, plus a "Create Tenant" button. On confirm, this provisions: the vendor record, an initial trial or active subscription period, and the owner's first staff account (supervisor_full, is_owner: true) — with a way to generate/share their first-login credentials (e.g. a one-time setup link or a displayed temporary password).

💳 5. Plans Management
Layout: A list of plan cards or rows (similar density to the Tenants list but far fewer rows, since plans are few), with an "Add Plan" button and an edit/archive action per plan.

Per-plan content: name, price, billing interval (monthly/annual — annual visibly shows a different, presumably discounted price), currency (EGP), and an entitlements checklist — a clear table/list of every capability and limit this plan grants, e.g.:

Max active couriers
Max staff accounts
Max service zones
Landing-page content editor: on/off
Advanced payroll export: on/off
How it works: This checklist is the single source of truth for what a plan unlocks — not something buried in code. Editing a plan's entitlements here is what determines what every tenant on that plan can access by default (see Requirement 6 below for per-tenant exceptions). Archiving a plan hides it from the onboarding wizard's picker without deleting existing tenants already on it.

🎛️ 6. Per-Tenant Entitlement Overrides
Layout: Accessed from a tenant's detail page — a focused screen listing every entitlement from the Plans catalogue as a row, with three selectable states per row.

The three states per capability:

Inherited from plan (default — shown in a neutral/grey state)
Manually enabled (override on — green indicator)
Manually disabled (override off — red indicator, even if the plan would normally include it)
How it works: For every row, the UI always shows the resolved/effective value — i.e. "this tenant currently has access to X, because [plan default / manual override]" — never just the raw override flag in isolation, so the operator never has to mentally compute plan + override themselves. This resolved value is what the vendor's own dashboard is meant to check at runtime (the actual runtime wiring across every dashboard feature is flagged as a larger follow-up task, not part of this first build).

💰 7. Billing Operations
Layout: Two related views — a per-tenant billing tab (inside the tenant detail page) and a lightweight payment-history list.

Content and features:

Trial countdown: days remaining, shown both here and surfaced in the Overview's attention queue.
Renewal/expiry dates.
Manual billing actions: "Mark payment received," "Record payment failure," "Extend/shorten subscription period" (date picker), each requiring confirmation.
Payment history table: every recorded payment for this tenant, extending the existing PaymentLog type with a plan_id reference — amount, date, method, status.
Explicitly not included: no live gateway integration (no Paymob/Stripe/Fawry webhook processing in this version) — everything here is manually operator-entered, with the data model built so a future automated integration can plug in without reshaping this screen.

🎁 8. Coupons & Discounts
Layout: A list of coupon codes (table: code, discount, applicable plan(s), validity window, usage count/limit, status), with a "Create Coupon" form.

Per-coupon fields:

Unique code (e.g. WELCOME20)
Discount type: percentage or fixed amount
Applicable plan(s): a specific plan, or platform-wide (all plans)
Validity window: start date → end date
Usage limits: total redemption cap, and/or one-redemption-per-tenant
Live usage counter: how many times it's been redeemed, and by which tenants (expandable list)
Special case: coupons can explicitly target annual billing only, since annual and monthly are separately priced — useful for an "annual plan discount" campaign.

📝 9. Landing-Page Content Oversight
Layout: Accessed per-tenant (likely a tab inside the tenant detail page) — shows a live preview or structured read-out of that tenant's landing_content JSON (hero text, "why join us" items, "how it works" steps, FAQ entries — the same structure the vendor-side CMS task is building).

How it works: Read-only for support role. For super_admin, an "emergency edit" mode is available — any edit made here is clearly logged in that tenant's audit trail as a platform override, distinguishing it from the vendor's own self-edits. This is not a separate content system — it reads and writes the exact same data the vendor edits from their own /dashboard/settings, just from the operator's side, for catching problems (inappropriate content, broken copy) or fixing things when a vendor owner is unreachable.

👥 10. Cross-Tenant Staff Directory
Layout: A single flat, searchable/filterable table spanning every tenant — columns: staff name, role, tenant (company name, clickable), active/inactive, is-owner flag.

How it works: Read-only except for the same two emergency actions available from a tenant's own detail page (reset password, deactivate) — this view exists so a support agent investigating a ticket doesn't have to know which tenant a staff member belongs to in advance; they can search by the staff member's name directly across the whole platform.

How the pages connect to each other

```
/admin/login
     ↓
/admin (Overview) ──→ clicking a queue item ──┐
     │                                         ↓
     ├─→ Tenants (list) ──→ Tenant Detail ──┬─→ Entitlement Overrides
     │                                        ├─→ Billing Operations tab
     │                                        ├─→ Landing-Content Oversight tab
     │                                        └─→ "View as tenant" (impersonation)
     ├─→ Plans (standalone, referenced by onboarding wizard & tenant detail)
     ├─→ Coupons (standalone, referenced during billing)
     ├─→ Staff Directory (standalone, cross-tenant)
     └─→ "+ New Tenant" → 5-step Onboarding Wizard → lands on new Tenant Detail
```
