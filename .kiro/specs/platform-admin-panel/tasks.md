# Tasks: Platform Super-Admin Panel (`/admin`)

> Reference: `design.md` (section numbers in parentheses). The order follows the brief, with one
> addition: a data model and pure logic task (P2) before the screens, because the tenants list
> itself shows the plan and MRR.
>
> **After every task:** `npx tsc --noEmit`, `npm run lint` and `npm run test:payroll` pass. Update
> and run `scripts/smoke-admin.mjs`, rerun `scripts/smoke-rbac.mjs` to confirm `/dashboard` is
> unaffected, then commit.
>
> **Invariants for every task:**
> - No new packages, no floating point in any amount.
> - The first line of every `/api/admin` route is `requireAdmin` or `requireAdminTenant`.
> - Every write goes through `src/lib/platform/service.ts` with an audit event.
> - Every high-impact action goes through `ReasonDialog`.
> - No response carries a hash or a full national id.

---

## Before starting

- [x] P0. Decisions and setup
  - [x] The owner approved §2 of `design.md` and the defaults in §14.
  - [x] The production-guardrails owner was told that R21.16 to R21.18, KW-03, KW-04 and row 28 of
    C10 describe behavior that changed in `15d584f` (§3). That file is not edited from here.
  - [x] The owner adds `PLATFORM_BOOTSTRAP_EMAIL` and `PLATFORM_BOOTSTRAP_PASSWORD` to `.env` (§4.2).
    Tests read the same pair from `.env` through `@next/env` and never print it.

---

## Tasks

- [x] P1. Operator identity and audit log; fix the regression (§4, §5.1, §6.6, §10, D20)
  - Done: unit tests 70/70, `smoke-admin.mjs` 49/49, `smoke-rbac.mjs` 104/104, tsc and lint clean.
    The browser could not launch in the agent environment, so the visual RTL pass is pending.
  - **Model and signing:**
    - `src/types/index.ts`: `PlatformRole`, extended `SuperAdmin`, `PlatformOperator`, `PlatformAuditEvent`.
    - `src/lib/platform/permissions.ts` (pure) with `__tests__/permissions.test.ts`.
    - `src/lib/security/signing.ts`: `admin` and `support` tokens, with tests that they are not
      interchangeable with `staff` and `portal` tokens.
  - **Data:** `src/lib/repository.ts` gains the operators section and the audit section
    (`appendAuditEvent`, `getAuditEvents`; no update, no delete) and the store key goes to `V5`.
    Then `src/lib/platform/audit.ts`.
  - **Session:** `src/lib/platform/bootstrap.ts`, `session.ts`, `client.ts`. `.env.example` lists both
    variables, empty.
  - **Routes:**
    - `/api/admin/{login,logout,password}`.
    - `/api/admin/operators`, `/api/admin/operators/[id]`, `/api/admin/operators/[id]/password`.
    - `GET /api/admin/audit`.
  - **Pages:**
    - Move `layout.tsx`, `loading.tsx` and `page.tsx` into `src/app/admin/(console)/`; the layout calls
      `requireAdminPage()` and renders `AdminSidebar`.
    - `src/app/admin/(auth)/{layout,login/page,change-password/page}.tsx`. The login page shows a "not
      configured" state when the variables are missing.
    - `/admin/settings` (operators) with `OperatorsManager` and `CredentialsHandoff`.
  - **Regression fix:**
    - `POST /api/admin/tenants/[id]/status` (`suspend`, `reactivate`, `mark_expired`) through
      `service.changeTenantStatus` with an audit event, then `ReasonDialog`.
    - In today's `AdminView`: suspend/reactivate buttons replace the dropdown; delete `VendorActions.tsx`.
  - **Verification** (`scripts/smoke-admin.mjs`):
    - 401 without a session.
    - Bootstrap sign-in; create a `support` operator, sign in as it and change its one-time password.
    - `support` gets 403 on `status` and on `operators`.
    - A staff cookie does not open `/api/admin`; an operator cookie does not open `/api/supervisors`.
    - Suspension writes an event.
    - Nobody deactivates themselves; at least one active `super_admin` remains.
  - commit: `feat(admin): platform operator login, roles, audit log; fix tenant status change`
  - _Requirements: 1, 3.3 (suspension)_

- [x] P2. Data model and pure logic (§6, §8, §11)
  - Done: unit tests 94/94, both smoke tests pass, tsc and lint clean. `queries.ts` moved to P3,
    where the lists that use it are built.
  - **Types** in `src/types/index.ts`: `BillingInterval`, `Plan`, `VendorSubscription`, `Coupon`,
    `CouponDiscount`, `CouponRedemption`, and the extended `PaymentLog` (`amount_piasters` instead of `amount`).
  - **Pure modules** in `src/lib/platform/`, each with tests:
    - `entitlements.ts`: catalogue, `resolveEntitlements`, `entitlementChecker`, `parse*`.
    - `billing.ts`: `effectiveStatus`, `canTransition`, `addBillingInterval`, `mrrPiasters`, `expectedPaymentPiasters`.
    - `coupons.ts`: `normalizeCouponCode`, `couponProblem`, `discountFor`.
    - `rules.ts`: slug, reserved words, reason, plan, coupon and operator input.
    - `queries.ts`: parsing, filtering, sorting and paging of the tenant, staff and payment lists; `attentionQueue`.
    - Add the glob `src/lib/platform/__tests__/*.test.ts` to `test:payroll`.
  - **Repository:** plans, subscriptions, overrides, coupons and redemptions, payments; then `getAllSupervisors`.
  - **Demo data:** `src/lib/mockPlatformData.ts` (§6.7), `mockPayments` in piasters,
    `PAYMENT_METHOD_LABELS` gains `bank_transfer` and `cash`. `AdminView` shows amounts with `formatPiasters`.
  - `supabase/migrations/0006_platform_admin.sql` (§11).
  - commit: `feat(admin): plans, subscriptions, entitlements, coupons data model`
  - _Requirements: 5, 6, 7, 8 (model)_

- [x] P3. Tenants list and detail (§5.3, §7.2, §7.3, D13, D14, D18)
  - Done, with the `screens.md` layout: the detail is one scrollable page with a section bar (profile,
    plan and billing, usage, staff, content, activity), not tabs. The table kit is
    `components/admin/kit.tsx` plus `table-styles.ts`; bulk actions include `extend_trial`.
    Verified by `smoke-admin.mjs`: the slug change (new page answers, old shows not found), the
    reset ending the member's open session. Keyboard reachability was not audited separately.
  - **Queries:** `src/lib/platform/queries.ts` (moved from P2) with tests: parsing, filtering,
    sorting and paging of the tenant, staff and payment lists, and `attentionQueue`.
  - **Table kit:** `src/components/admin/table/` (`AdminTable`, `SortHeader`, `TableToolbar`, `BulkBar`,
    `Pagination`). `TenantsTable` replaces the `AdminView` table.
  - **`/admin/tenants`:**
    - List state in the URL: search; status and plan filters; sort by signup, trial end or MRR.
    - Bulk actions: `suspend`, `reactivate`, `mark_expired`, via `POST /api/admin/tenants/bulk` with a
      per-tenant report.
  - **`/admin/tenants/[id]`:**
    - Header.
    - Tabs `overview` (profile, usage, subscription summary), `team`, `activity`.
    - `PATCH /api/admin/tenants/[id]/profile`: name, slug (D14 warning), color.
  - **Emergency actions on tenant staff:**
    - `PATCH /api/admin/staff/[id]` and `POST /api/admin/staff/[id]/password`, with the owner warning.
    - Staff rows pass through `withoutStaffCredentials`.
  - Delete `AdminView.tsx` once split; the payments table moves to `PaymentsTable` in P8.
  - **Verification:**
    - A slug change opens `/v/<new>` and gives 404 on the old one.
    - Resetting the owner's password ends their open `/dashboard` session (401 on the next request).
    - Every action is reachable from the keyboard.
  - commit: `feat(admin): tenants list and tenant detail`
  - _Requirements: 3.1, 3.2, 3.3 (profile and suspension)_

- [x] P4. Plans (§7.5, D8, D9)
  - Done: `/admin/plans` with the table, the entitlement matrix and an editor sheet (no separate
    `/new` and `/[id]` pages). Verified: a price change leaves a subscribed tenant's MRR alone, an
    entitlement change reaches its tenants at once and needs a reason, a used plan answers 409 on delete.
  - `/admin/plans`: plans table, entitlement matrix (`PlanMatrix`), "show archived" toggle.
  - `/admin/plans/new` and `/admin/plans/[id]`: `PlanForm` with the entitlement editor.
  - Routes `/api/admin/plans` and `/api/admin/plans/[id]` (archive; delete only per D9, else 409).
  - A confirmation with the affected tenant count when editing a used plan's entitlements.
  - **Verification:**
    - A plan price change leaves a subscribed tenant's `price_piasters` unchanged.
    - An entitlement change updates that tenant's effective value at once.
  - commit: `feat(admin): plans and entitlement matrix`
  - _Requirements: 5_

- [x] P5. Per-tenant entitlement overrides (§6.2, §7.6, D7)
  - Done as the focused screen `/admin/tenants/[id]/entitlements` (`screens.md` §6), opened from the
    billing block. Expiry is covered by the `entitlements` unit tests; `support` gets 403 on writes.
  - `src/lib/platform/entitlements-server.ts`: `getTenantEntitlements` and `planLimitResponse`, the
    published interface for the follow-up enforcement task.
  - The `entitlements` tab (`EntitlementsEditor`) and its routes: `GET /api/admin/tenants/[id]/entitlements`,
    `PUT` and `DELETE` on `/api/admin/tenants/[id]/entitlements/[key]`.
  - **Verification:**
    - Each of the three states for each kind.
    - An override with a past expiry returns to the inherited value.
    - `support` sees the table read-only.
  - commit: `feat(admin): per-tenant entitlement overrides`
  - _Requirements: 6_

- [x] P6. Coupons (§6.4, §7.8, D10)
  - Done: `/admin/coupons` with the table, live usage with the expandable tenant list, and a create
    sheet (no separate pages). Discount, plans and interval are locked after creation.
  - `/admin/coupons`, `/admin/coupons/new`, `/admin/coupons/[id]` (`CouponForm`, redemptions table).
  - Routes `/api/admin/coupons`, `/api/admin/coupons/[id]` (edit limits after first use), `/api/admin/coupons/preview`.
  - **Verification:**
    - Every `couponProblem` reason shows an Arabic message.
    - An annual-only coupon is refused on a monthly subscription.
    - `once_per_tenant` and `max_redemptions` work.
  - commit: `feat(admin): coupons`
  - _Requirements: 8_

- [x] P7. Onboarding wizard (§7.4)
  - Done: `components/admin/onboarding/TenantWizard.tsx`, with the step rules in
    `src/lib/platform/onboarding.ts` (unit-tested). Live slug check, plan cards with the annual
    saving, trial or paid start, coupon preview, logo and color with a live preview (the logo is
    uploaded right after creation), entitlements prefilled from the plan, review with edit links,
    a warning before leaving with unsaved input. Driven end to end in headless Edge; the API path
    (duplicate slug or email, no partial data, owner sign-in and password change) in `smoke-admin.mjs`.
  - `/admin/tenants/new` with its five steps (`onboarding/*`), and `GET /api/admin/tenants/slug-check`.
  - `POST /api/admin/tenants` through `service.provisionTenant`: full validation before any write, then
    the tenant, subscription, coupon, overrides, owner and events.
  - Success screen `CredentialsHandoff`: password shown once; links to the tenant detail and its page.
  - **Verification:**
    - Create a test tenant end to end, then sign in as its owner on `/dashboard/login` and change the password.
    - A duplicate slug or email answers 400 with the right field and leaves no partial data.
  - commit: `feat(admin): tenant onboarding wizard`
  - _Requirements: 4_

- [x] P8. Billing (§7.7, §8)
  - Done: the billing block on the tenant page and the aggregate `/admin/billing`. Verified: every
    subscription action, integer amounts, a payment turning a trial active, failures needing a reason.
  - `POST /api/admin/tenants/[id]/subscription`: `change_plan`, `extend_trial`, `end_trial`, `adjust_period`.
  - `GET` and `POST` on `/api/admin/tenants/[id]/payments`: payment with extension, and failure.
  - `service.applyPayment` is the same function a webhook will call later.
  - The `billing` tab (`RecordPaymentForm`, `PaymentsTable`) and the aggregate `/admin/billing`.
  - `extend_trial` joins the bulk actions.
  - **Verification:**
    - Every row of the transition table (§8) is allowed or refused as documented.
    - Every amount in responses is an integer.
    - A payment on a trialing tenant turns it `active`.
  - commit: `feat(admin): billing operations`
  - _Requirements: 7, 3.3 (plan and trial changes)_

- [x] P9. Tenant staff directory and support sessions (§7.10, §9)
  - Done. Verified: writes (vendor, notes, status, payslips) answer 403 `support_read_only`,
    documents 403, national ids masked, the banner shows, start and end are audited, deactivating
    the operator ends the open session, and `smoke-rbac.mjs` still passes 104/104.
  - `/admin/staff` (`StaffDirectory`), reusing the P3 emergency routes.
  - **Support session:**
    - `POST /api/admin/tenants/[id]/impersonate` and `POST /api/admin/impersonation/end`.
    - In `/dashboard`, the four §9 files: `staff/session.ts`, `(app)/layout.tsx`, `DashboardSidebar.tsx`,
      `api/staff/logout/route.ts`.
  - **Verification:**
    - Every dashboard write during support answers 403 `support_read_only`, including documents,
      notes, status and payroll.
    - National ids are masked.
    - The bar is visible.
    - Ending writes an event.
    - Deactivating the operator ends the support session.
    - `smoke-rbac.mjs` still passes in full.
  - commit: `feat(admin): cross-tenant staff directory and read-only support sessions`
  - _Requirements: 10, 3.3 (support view)_

- [ ] P10. Tenant landing content and logo, **waits for vendor-cms A1, A3, A5** (§7.9, D17)
  - Logo part done early: `src/lib/branding/logo.ts`, `POST`/`DELETE /api/admin/tenants/[id]/logo`,
    public `GET /api/vendors/[id]/logo`, used by the wizard (step 3) and profile editing. vendor-cms
    A3 reuses these and adds the tenant-side handlers. The content section is a placeholder until
    `landing_content` exists (A1).
  - The `content` tab:
    - Read with `resolveLandingContent`.
    - Emergency edit with `LandingContentEditor` itself and an injected save.
    - `GET` and `PUT` on `/api/admin/tenants/[id]/landing-content` with the same `parseLandingContent`.
  - `POST` and `DELETE` on `/api/admin/tenants/[id]/logo` with the A3 storage service. The logo field in
    the wizard (step 3) and in profile editing.
  - commit: `feat(admin): landing content and logo overrides`
  - _Requirements: 9, 3.3 (logo), 4 (step 3)_

- [x] P11. Overview and full activity log, **last, once the data exists** (§7.1, §10)
  - Done: KPIs (active tenants, MRR, trials, couriers and applicants), status tiles linking to the
    filtered list, the attention queue (`AttentionQueue`, sortable, rows open the tenant at the right
    section), and the last 15 events without sign-ins. `AdminView.tsx` is deleted.
  - `(console)/page.tsx`: KPIs, status breakdown, "needs your attention" with its five reasons and
    permission-aware buttons (`AttentionQueue`), recent activity (`ActivityFeed`).
  - `/admin/activity` with filters.
  - **Verification:**
    - `attentionQueue` tests cover the five reasons.
    - With the demo data, the `v-001` trial (ends in 5 days) and the `v-002` period (ends in 4 days) show.
    - `support` has no write buttons.
  - commit: `feat(admin): command-center overview`
  - _Requirements: 2_

- [x] P12. Docs and final verification
  - Done: README and the three steering files updated (English). Unit tests 122/122,
    `smoke-admin.mjs` 144/144, `smoke-rbac.mjs` 104/104, tsc and lint clean, isolated production
    build passes. RTL pass in headless Edge (the Playwright browser is blocked on this machine) at
    1440, 1100 and 390 px: no page overflows horizontally, and every screen was screenshotted.
  - `README.md` (platform console section, bootstrap variables), `.kiro/steering/product.md` (the two
    separate surfaces, running `/admin`), `security.md` (`requireAdmin`, audit log, support session),
    `structure.md` (`lib/platform/`, `components/admin/`, `app/admin/(auth|console)`). New text in English.
  - Isolated build, both smoke tests, and a manual RTL pass on desktop and mobile for every screen.
  - _Requirements: all_

---

## Suggested follow-ups (outside this spec)

- **TOTP 2FA for operators** (§14 question 6).
- **Entitlement enforcement in `/dashboard`** through `getTenantEntitlements`: the four limits first, then features.
- **Suspension enforcement** (D19): block staff sign-in, close the application form.
- **Scheduled job** that persists expired subscriptions (`actor_type: 'system'`).
- **Payment gateway:** a webhook that calls `applyPayment`.
- **Hide write buttons during a support session.**
