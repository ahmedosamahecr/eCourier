# Design: Platform Super-Admin Panel (`/admin`)

> Turns `requirements.md` into an implementable design. Terms used throughout:
> **tenant** = a delivery company (`Vendor`); **operator** = a member of the platform team
> (`SuperAdmin`); **tenant staff** = `Supervisor`; **plan** = `Plan`; **entitlement** = what a plan
> allows a tenant (a feature or a limit); **permission** = what an operator's role allows;
> **override** = an entitlement change for one tenant.
>
> **Status:** the owner approved §2 and the defaults in §14 before P1 started.

---

## 1. Decisions and departures from the brief

| # | Decision | Reason |
|---|---|---|
| D1 | **The `Vendor` type does not change.** Plan and billing data live in a companion table, `vendor_subscriptions` (one row per tenant, keyed by `vendor_id`). Status, trial end and period end stay on `vendors` as the **single source**, with no copy | Departs from "extends this record". The `Vendor` object reaches the tenant's browser (`(app)/layout.tsx` passes it to the sidebar; `PATCH /api/vendors/[id]` returns it), so any commercial field added to it (a negotiated price, a coupon, gateway ids) would travel there. production-guardrails fixtures also compare whole `Vendor` objects |
| D2 | **`PaymentLog.amount` (pounds, `DECIMAL`) is replaced by `amount_piasters` (integer)**, plus billing fields and `plan_id` | The brief forbids a second money representation. `AdminView` is the only consumer of the type today, and it is being rebuilt |
| D3 | **Separate operator cookie** `ecourier_admin`: 12 hours, `SameSite=Strict`, token scope word `admin` | Same pattern as `staff/session.ts`. Higher privilege, shorter life. The scope word keeps operator, staff and portal tokens from being swapped for one another |
| D4 | **No credentials in code.** The first `super_admin` comes from `.env` (`PLATFORM_BOOTSTRAP_EMAIL`, `PLATFORM_BOOTSTRAP_PASSWORD`) when no operator exists; every other operator is created in Settings with a one-time password | Constraint 4 of the brief. Unlike the demo tenant team (`demo1234`), the platform console is never seeded with a known password |
| D5 | **Operator roles map to named permissions** (`src/lib/platform/permissions.ts`); routes ask for a permission, never a role name. `support` = view + support session only | Same pattern as the tested `staff/permissions.ts` |
| D6 | **The entitlement catalogue is code; its values are data.** Every key needs enforcement code somewhere, so the list itself is code. Values per plan live in `plans.entitlements` (JSONB), tenant overrides in a table. Resolution is a pure `resolveEntitlements` plus a server `getTenantEntitlements(vendorId)`: the interface the follow-up enforcement task calls | The Stigg/Schematic pattern named in the brief: repricing and repackaging need no deploy |
| D7 | **Two entitlement kinds:** `feature` with three states (inherited, on, off) and `limit` with three states (inherited, custom number, unlimited). An override may carry an expiry date | Generalizes Req 6's three states to numeric limits. The expiry covers "temporary feature trial" |
| D8 | **Changing a plan's price does not reprice existing tenants.** The price is locked in `vendor_subscriptions.price_piasters` until the plan or interval changes. **Changing a plan's entitlements applies at once** to all its tenants, after a confirmation that shows how many are affected | The first is grandfathering; the second is the point of entitlements as data |
| D9 | **A plan in use is archived, never deleted.** Hard delete only for a plan no subscription, payment or coupon references; otherwise 409 | Billing history refers to the plan |
| D10 | **Coupons:** a whole percent from 1 to 100, or a fixed amount in piasters. The discount is locked into the subscription price and lasts while the tenant stays on the same plan and interval. One coupon per subscription. An `interval` field covers the annual-only case | The brief asks for no coupon duration (once vs repeating); deferred as an open question |
| D11 | **Effective status is computed, never written during a render.** `effectiveStatus(vendor, now)` shows a stored `active`/`trial` whose end has passed as "expired (not updated)" and lists it under "needs attention". Persisting `expired` is an explicit, audited operator action (single or bulk) until a scheduled job exists | No side effects in GET renders (prefetch triggers them) |
| D12 | **A support session runs on the real `/dashboard`, read-only.** Separate cookie `ecourier_support`, 30 minutes. `requireStaff` refuses every write. `applicants.documents` is never granted (national id masked, no identity images) | The **only** change to `/dashboard` code, in the 4 files listed in §9, under Req 3.3 which allows extending it |
| D13 | **Platform emergency actions may target a tenant owner** (password reset, deactivation). The `/dashboard` rule "the owner cannot be deactivated" protects a tenant from locking itself out; the platform sits above it. A tenant without an active owner shows under "needs attention" | Req 3.2 asks to deactivate a compromised account. The UI recommends resetting the password first (it already ends every session) and deactivating only when needed |
| D14 | **`super_admin` may change a slug**, with an explicit warning that old links stop working: the application page, the tracking portal and the courier portal installed on phones. No redirect history in v1 | Req 3.3 |
| D15 | **Every high-impact action requires a reason** (5 to 300 characters), stored on its audit event. The audit log is append-only: no update or delete API, and a SQL trigger refuses `UPDATE` and `DELETE` | Quality bar 4 |
| D16 | **Credential handoff:** the one-time password is shown once with a copy button and is never stored in clear. **No prefilled WhatsApp links** | The project sends no email. A `wa.me` link with the text puts the password in a URL (browser history, intermediaries) |
| D17 | **Req 9 (landing content) and logo editing wait for vendor-cms wave A** (A1 model, A3 logo storage). All other tasks are independent | No second content model (Req 9). When A5 is built, `LandingContentEditor` takes an injectable `onSave` so the platform can reuse it as is |
| D18 | **List state lives in the URL** (`?q=&status=&plan=&sort=&dir=&page=`); filtering, sorting and paging run on the server through pure functions. One composite table kit (`src/components/admin/table/`) serves every list | Works at thousands of tenants, not just the four seeded. Shareable links. No new primitive in `ui/`: the kit is built from existing components and the table styling already in `AdminView` |
| D19 | **The effect of suspension is defined here and enforced in a follow-up:** tenant staff cannot sign in and the public application form closes; the courier portal stays readable | Enforcement touches `/dashboard` and `/v`, like entitlement enforcement. Couriers are owed money and must still see their payslips |
| D20 | **The platform panel never changes tenant status through the tenant route.** `POST /api/admin/tenants/[id]/status` replaces the old `PATCH /api/vendors/[id]` call | Opening `subscription_status` on the tenant route would let any tenant activate its own subscription |

---

## 2. Approved data changes

1. **`PaymentLog` (D2):** drop `amount` (pounds); add `amount_piasters`, `plan_id`, `billing_interval`, `period_start`/`period_end`, `reference`, `note`, `source`, `external_id`, `recorded_by`, `created_at`. SQL backfills `ROUND(amount * 100)` before dropping the column.
2. **`Vendor` (D1):** no TypeScript change. SQL only: `vendors.password_hash` becomes nullable; it is unused since `0005` (owners sign in as a `supervisors` row), and while it is `NOT NULL` no tenant can be created in SQL.
3. **`SuperAdmin`:** gains `name`, `role`, `is_active`, `must_change_password`, `last_login_at`, `password_hash`. Nothing else in the code consumes it.
4. **Companion table instead of fields on `Vendor`** (D1).
5. **RLS on `super_admins` and `payment_logs`** (§11 item 9): both exist since `0001` without RLS, and the first holds operator password hashes. Enabling RLS assumes the repository uses the service role key on the server once Supabase is connected.

---

## 3. Current state and touch points

- **`/admin` today:** `src/app/admin/{layout,page,loading,VendorActions}.tsx` and `src/components/admin/AdminView.tsx`. No sign-in. KPIs, a tenants table with a status dropdown, and a payments table (`amount` in pounds).
- **Regression:** since `15d584f`, `PATCH /api/vendors/[id]` needs a tenant staff session and refuses `subscription_status`, so the `/admin` status dropdown fails (verified: 401). Fixed in P1 by the platform route (D20).
- **Conflict with production-guardrails:** R21.16 to R21.18, KW-03, KW-04 and row 28 of C10 describe the pre-`15d584f` behavior; that spec's own design logged this as an open question. Reported to its owner; this spec does not edit that file.
- **vendor-cms wave A is not built:** no `landing_content`, `logo_file_id` or `GET /api/vendors/[id]/logo` yet (D17).
- **Read from `/dashboard` without changes:** `Supervisor`, `SupervisorRole`, `ROLE_META`, `withoutStaffCredentials`, `withoutIdentity`, `setSupervisorPassword`, `updateSupervisor`, `getApplicantsByVendor`, `getPayslipsByVendor`, and the email/name helpers in `src/lib/staff/team-rules.ts`.

---

## 4. Operator identity and session (Req 1)

### 4.1 Model (`src/types/index.ts`)

```ts
export type PlatformRole = 'super_admin' | 'support';

export interface SuperAdmin {
  id: string;
  email: string;                 // login id, unique case-insensitively, stored lowercase
  name: string;
  role: PlatformRole;
  is_active: boolean;            // false = no sign-in; its sessions (and support sessions) stop on the next request
  password_hash?: string | null; // scrypt (src/lib/security/password.ts)
  must_change_password: boolean;
  last_login_at?: string | null;
  created_at: string;
}

/** What reaches a browser about an operator: everything except the hash. */
export type PlatformOperator = Omit<SuperAdmin, 'password_hash'>;
```

Repository ("Platform" section): `withoutAdminCredentials`, `getSuperAdmins`, `getSuperAdminById`, `getSuperAdminByEmail`, `createSuperAdmin`, `updateSuperAdmin(id, Pick<'name'|'role'|'is_active'>)`, `setSuperAdminPassword(id, hash, mustChange)`, `recordAdminLogin`.

### 4.2 First account (`src/lib/platform/bootstrap.ts`)

`ensureBootstrapAdmin()`: when no operator exists and both variables are set, and the password has at least 12 characters with letters and digits, it creates a `super_admin` named «مدير المنصة» with `must_change_password: false`. Called by the login route before the lookup, and by the login page to show a "not configured" state. A module-level promise serializes concurrent first calls.

- Without the variables, `/admin/login` names the two variables and where they go (`.env`), never a value.
- `.env.example` lists both, empty, with a comment, as for `APP_SECRET`.
- In mock mode memory resets on every restart: the bootstrap account comes back alone, and operators created in Settings are lost.
- In production the variables are removed once real operators exist (stated in README).

### 4.3 Tokens (`src/lib/security/signing.ts`)

| Token | Shape | Scope | Lifetime | Signature covers |
|---|---|---|---|---|
| Operator session | `<adminId>.<exp>.<sig>` | `admin` | 12 hours | the operator's password hash |
| Support session | `<adminId>.<vendorId>.<exp>.<sig>` | `support` | 30 minutes | the operator's password hash and `vendorId` |

Functions: `createAdminToken` / `adminTokenSubject` / `verifyAdminToken`, and `createSupportToken` / `supportTokenClaims` / `verifySupportToken`, built like `createStaffToken` and keyed by `APP_SECRET`. A password change ends the operator's session and every support session it opened.

### 4.4 Session (`src/lib/platform/session.ts`)

```ts
export const ADMIN_COOKIE = 'ecourier_admin';      // HttpOnly, SameSite=Strict, Secure in production, path=/

export interface AdminSession {
  admin: SuperAdmin;                               // full row; never passed to a browser
  permissions: ReadonlySet<PlatformPermission>;
}
export interface AdminClientInfo { id: string; name: string; email: string; role: PlatformRole; permissions: PlatformPermission[] }

/** For /api/admin routes: same origin for non-GET/HEAD (403) → session (401) → pending one-time password (403) → permission (403). */
export async function requireAdmin(req: NextRequest, permission?: PlatformPermission, options?: { allowPendingPassword?: boolean }): Promise<AdminAuth>;
/** The same plus the tenant the route works on; an unknown tenant is 404. */
export async function requireAdminTenant(req: NextRequest, permission: PlatformPermission, vendorId: string): Promise<AdminTenantAuth>;
export const getAdminSession: () => Promise<AdminSession | null>;   // React cache, one lookup per request
export async function requireAdminPage(nextPath?: string, options?): Promise<AdminSession>;  // else redirect('/admin/login?next=…')
export function adminForClient(session: AdminSession): AdminClientInfo;
export function safeAdminNextPath(raw): string;   // only /admin…, no //, \ or line breaks
export function setAdminCookie(res, admin): void;
export function clearAdminCookie(res): void;
```

A tenant staff session never opens `/admin`, and an operator session never opens `/dashboard`: separate cookies, tables and signing scopes. The single exception is the support session in §9, issued by the platform and read-only.

### 4.5 Roles → permissions (`src/lib/platform/permissions.ts`, pure, no imports)

| Permission | Covers | super_admin | support |
|---|---|:-:|:-:|
| `platform.view` | Reading every section: overview, tenants, plans, coupons, billing, tenant staff, audit log | ✓ | ✓ |
| `tenants.impersonate` | Read-only support session on a tenant's dashboard | ✓ | ✓ |
| `tenants.manage` | Creating a tenant; editing its profile (name, slug, color, logo); suspend, reactivate, mark expired | ✓ | – |
| `billing.manage` | Plan changes, trial extend/end, period adjustment, payments and failures, applying a coupon | ✓ | – |
| `entitlements.manage` | Per-tenant entitlement overrides | ✓ | – |
| `catalog.manage` | Plans and coupons | ✓ | – |
| `staff.emergency` | Resetting a tenant staff member's password, deactivating or reactivating them | ✓ | – |
| `content.override` | Emergency edit of a tenant's landing content | ✓ | – |
| `operators.manage` | Platform operators (Settings) | ✓ | – |

### 4.6 Sign-in, sign-out, password

- `POST /api/admin/login { email, password }`: same origin, `ensureBootstrapAdmin()`, then limiters stricter than the staff ones (5 tries per email, 20 per IP, per 15 minutes). One message for every failure, deactivated accounts included. On success: `recordAdminLogin`, an `operator.signed_in` event, the cookie.
- `POST /api/admin/logout`: clears `ecourier_admin` and `ecourier_support` together.
- `POST /api/admin/password`: same rules as `/api/staff/password`, minimum length 12.
- Pages: `/admin/login` and `/admin/change-password` in an `(auth)` group without the sidebar.

---

## 5. Structure: pages, API, navigation

### 5.1 Pages

```
src/app/admin/
├── (auth)/
│   ├── layout.tsx                  Wordmark + card, no session
│   ├── login/page.tsx
│   └── change-password/page.tsx
└── (console)/
    ├── layout.tsx                  requireAdminPage() + AdminSidebar (today's layout.tsx moves here)
    ├── loading.tsx                 (moved)
    ├── page.tsx                    Overview, Req 2 (today's page.tsx, rewritten in P11)
    ├── tenants/page.tsx            Tenants list, Req 3.1
    ├── tenants/new/page.tsx        Onboarding wizard, Req 4
    ├── tenants/[id]/page.tsx       Tenant detail, Req 3.2/3.3/6/7/9 (?tab=…)
    ├── plans/page.tsx              Plans + entitlement matrix, Req 5
    ├── plans/new/page.tsx, plans/[id]/page.tsx
    ├── coupons/page.tsx            Coupons, Req 8
    ├── coupons/new/page.tsx, coupons/[id]/page.tsx
    ├── billing/page.tsx            Aggregate billing, Req 7
    ├── staff/page.tsx              Tenant staff directory, Req 10
    ├── activity/page.tsx           Full audit log
    └── settings/page.tsx           Operators (operators.manage)
```

`VendorActions.tsx` is deleted. `AdminView.tsx` is split: its tenants table becomes `TenantsTable`, its payments table `PaymentsTable`. Every page checks its own permission and renders a forbidden page on refusal, exactly as in `/dashboard`.

**Navigation** (`src/components/admin/AdminSidebar.tsx`, an independent copy of the `DashboardSidebar` structure; the original is not modified): Overview · Tenants · Plans · Coupons · Billing · Tenant staff · Activity · Settings (`operators.manage` only). Sections appear as their task lands. At the bottom: operator name, role badge, sign-out, and a "demo data" badge in mock mode.

### 5.2 API (`src/app/api/admin/`)

| Route | Method | Permission | Notes |
|---|---|---|---|
| `/api/admin/login` · `/logout` · `/password` | POST | §4.6 | |
| `/api/admin/tenants` | POST | `tenants.manage` + `billing.manage` | Wizard provisioning (§7.4) |
| `/api/admin/tenants/slug-check` | GET | `tenants.manage` | `?slug=` → `{ available, problem }` |
| `/api/admin/tenants/bulk` | POST | per action | `extend_trial` (`billing.manage`); `suspend`/`reactivate`/`mark_expired` (`tenants.manage`) |
| `/api/admin/tenants/[id]/profile` | PATCH | `tenants.manage` | `company_name`, `slug`, `theme_color`, `reason` |
| `/api/admin/tenants/[id]/logo` | POST, DELETE | `tenants.manage` | **Waits for vendor-cms A3**; reuses its storage service |
| `/api/admin/tenants/[id]/status` | POST | `tenants.manage` | `suspend`, `reactivate` or `mark_expired`, with `reason` |
| `/api/admin/tenants/[id]/subscription` | POST | `billing.manage` | `change_plan`, `extend_trial`, `end_trial`, `adjust_period` (§8) |
| `/api/admin/tenants/[id]/payments` | GET / POST | `platform.view` / `billing.manage` | History / record a payment or a failure |
| `/api/admin/tenants/[id]/entitlements` | GET | `platform.view` | Resolved entitlements with their sources |
| `/api/admin/tenants/[id]/entitlements/[key]` | PUT / DELETE | `entitlements.manage` | Set / clear an override |
| `/api/admin/tenants/[id]/landing-content` | GET / PUT | `platform.view` / `content.override` | **Waits for vendor-cms A1**; same `parseLandingContent` |
| `/api/admin/tenants/[id]/impersonate` | POST | `tenants.impersonate` | `reason` → support cookie (§9) |
| `/api/admin/impersonation/end` | POST | support cookie or operator session | Clears the support cookie, logs the event |
| `/api/admin/staff/[id]` | PATCH | `staff.emergency` | `is_active` with `reason` |
| `/api/admin/staff/[id]/password` | POST | `staff.emergency` | `reason` → one-time password |
| `/api/admin/plans` | GET / POST | `platform.view` / `catalog.manage` | |
| `/api/admin/plans/[id]` | PATCH / DELETE | `catalog.manage` | Archive via PATCH; delete per D9 |
| `/api/admin/coupons` | GET / POST | `platform.view` / `catalog.manage` | |
| `/api/admin/coupons/[id]` | PATCH | `catalog.manage` | Edit or deactivate; no delete after first use |
| `/api/admin/coupons/preview` | POST | `billing.manage` | `{ code, plan_id, interval, vendor_id? }` → discount in piasters, or the refusal reason |
| `/api/admin/audit` | GET | `platform.view` | `?vendorId=&action=&before=&limit=` for paging and for the smoke test |
| `/api/admin/operators` | GET / POST | `operators.manage` | |
| `/api/admin/operators/[id]` | PATCH | `operators.manage` | Name, role, active flag; not on oneself |
| `/api/admin/operators/[id]/password` | POST | `operators.manage` | Reset with a one-time password; not for oneself |

**General rules:** the first line of every route is `requireAdmin` or `requireAdminTenant`. Every write goes through `src/lib/platform/service.ts`, which validates, writes to the repository and appends the audit event in one step. Routes are thin wrappers; errors use the existing `badRequest`/`fieldError`/`unauthorized`/`forbidden`/`notFound`/`conflict`. No response carries a `password_hash` (operator or staff) or a full national id.

### 5.3 Shared table kit (`src/components/admin/table/`)

One composite kit for every list (tenants, plans, coupons, payments, tenant staff, operators, activity):

- `AdminTable`: columns as `{ id, header, cell, sortKey? }`, optional row selection. Styling is the existing `AdminView` table (`thead` with `bg-subtle`, `text-caption`, `hover:bg-accent/50`).
- `SortHeader`: a button inside `<th>` with `aria-sort`; changes `sort` and `dir` in the URL.
- `TableToolbar`: search (`Input`; `/` focuses it), filters (`Select`), and a status `SegmentedControl` with counts.
- `BulkBar`: shown when one or more rows are selected; count, allowed actions, "clear selection" (or `Escape`).
- `Pagination`: previous, next and "X–Y of Z", 50 rows per page.
- Checkboxes are native `checkbox` inputs with `accent-primary`: no new color or primitive.
- All state is in the URL. The page (a Server Component) reads it with `readTenantQuery(searchParams)` and applies `queryTenants(rows, query)` from `src/lib/platform/queries.ts` (pure, tested). Invalid values fall back to defaults.

**`ReasonDialog`:** the existing `ConfirmDialog` (it accepts `children`) with a `Textarea` for the reason. Every high-impact action goes through it.

---

## 6. Data model

### 6.1 Plan

```ts
export type BillingInterval = 'monthly' | 'annual';

export interface Plan {
  id: string;
  code: string;                    // /^[a-z0-9-]{2,32}$/, unique, immutable (reports, future gateway price ids)
  name: string;
  description: string;
  currency: 'EGP';
  monthly_price_piasters: number;  // integer ≥ 0
  annual_price_piasters: number;   // integer ≥ 0, for 12 months paid at once
  trial_days: number;              // 0–90, the default trial when subscribing to it
  entitlements: EntitlementValues; // §6.2
  is_archived: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}
```

Annual savings shown in the UI: `annualSavingsPercent(plan) = floor((monthly × 12 − annual) × 100 / (monthly × 12))` when the monthly price is above zero. Integer math throughout.

### 6.2 Entitlements (`src/lib/platform/entitlements.ts`, pure, no imports)

```ts
export type EntitlementKind = 'feature' | 'limit';
export type EntitlementValue = boolean | number | null;   // feature: boolean. limit: integer ≥ 0, or null = unlimited
export type EntitlementValues = Partial<Record<EntitlementKey, EntitlementValue>>;

export interface EntitlementDefinition {
  key: EntitlementKey;
  kind: EntitlementKind;
  label: string;          // Arabic, for the UI
  description: string;
  group: 'operations' | 'payroll' | 'team' | 'branding';
  default: EntitlementValue;   // always permissive: true or null
  enforcedAt: string;          // where the follow-up task enforces it (documentation only)
}

export interface EntitlementOverride {
  vendor_id: string;
  key: EntitlementKey;
  value: EntitlementValue;
  reason: string;
  expires_at: string | null;
  created_by: string;          // operator id
  created_at: string;
}

export type EntitlementSource = 'override' | 'plan' | 'default';
export interface ResolvedEntitlement {
  key: EntitlementKey;
  kind: EntitlementKind;
  value: EntitlementValue;                 // effective
  source: EntitlementSource;
  plan_value: EntitlementValue | undefined;
  override: EntitlementOverride | null;    // the active override only
}

export function resolveEntitlements(planValues: EntitlementValues | null, overrides: EntitlementOverride[], now: number): ResolvedEntitlement[];
export function entitlementChecker(resolved: ResolvedEntitlement[]): {
  has(key: EntitlementKey): boolean;                    // features
  limit(key: EntitlementKey): number | null;            // limits; null = unlimited
  allows(key: EntitlementKey, currentCount: number): boolean;  // currentCount < limit
};
export function parseEntitlementValues(input: unknown): Result<EntitlementValues>;   // plan editor
export function parseOverrideValue(key: EntitlementKey, input: unknown): Result<EntitlementValue>;
```

**v1 catalogue:**

| Key | Kind | Meaning | Enforced later at |
|---|---|---|---|
| `max_active_couriers` | limit | Couriers activated at the same time | Status change to `activated` |
| `max_staff_accounts` | limit | Active staff members | `POST /api/supervisors` and reactivation |
| `max_service_zones` | limit | Service zones | `POST /api/zones` |
| `max_active_projects` | limit | Active projects | `POST /api/projects` and unarchiving |
| `payroll` | feature | Weekly payroll | `/dashboard/payroll`, `/api/payroll/*` |
| `payroll_export` | feature | Payout sheet CSV | `/api/payroll/weeks/[w]/payout-sheet` |
| `courier_portal` | feature | Courier portal | `/v/[slug]/portal`, `portal-account` |
| `optional_services` | feature | Optional services | `/api/services*`, portal subscriptions |
| `landing_cms` | feature | Landing content editing | `content` tab (vendor-cms A5) |
| `custom_branding` | feature | Logo upload | Logo route (vendor-cms A3) |

**Resolution order:** active override (`expires_at` empty or in the future), then the plan value, then the default. Unknown keys in stored data are ignored. Defaults are permissive on purpose, so adding a key to the catalogue never takes a feature away from an existing tenant.

**Reusable server interface** (`src/lib/platform/entitlements-server.ts`):

```ts
/** What any later task calls: subscription → plan → overrides → resolveEntitlements. */
export async function getTenantEntitlements(vendorId: string, now = Date.now()): Promise<TenantEntitlements>;
// TenantEntitlements = { resolved: ResolvedEntitlement[] } & ReturnType<typeof entitlementChecker>

/** One answer for a route that hits a limit or asks for a feature outside the plan. */
export function planLimitResponse(key: EntitlementKey): NextResponse;  // 403 { error, code: 'plan_limit', key }
```

Subscription status (suspension, expiry) is not part of entitlement resolution; it is a separate gate (D19).

### 6.3 Tenant subscription

```ts
export interface VendorSubscription {
  vendor_id: string;                 // PK, 1:1 with vendors
  plan_id: string;
  billing_interval: BillingInterval;
  list_price_piasters: number;       // the plan's price for the interval when subscribing, locked (D8)
  discount_piasters: number;         // from the coupon, 0 without one
  price_piasters: number;            // list − discount ≥ 0, the cost of each period
  coupon_redemption_id: string | null;
  started_at: string;                // start of this plan and interval
  current_period_start: string | null;   // null during a trial
  external_provider: string | null;      // a future gateway; null = manual
  external_subscription_id: string | null;
  updated_at: string;
}
// Status = vendors.subscription_status, trial end = vendors.trial_ends_at,
// period end = vendors.subscription_ends_at. One source each (D1).
```

`mrrPiasters(sub)`: the price itself for monthly, `Math.round(price / 12)` for annual. Totals include only tenants whose effective status is `active`.

### 6.4 Coupon

```ts
export type CouponDiscount =
  | { type: 'percent'; percent: number }          // integer 1–100
  | { type: 'fixed'; amount_piasters: number };   // integer ≥ 1

export interface Coupon {
  id: string;
  code: string;                       // /^[A-Z0-9][A-Z0-9-]{2,23}$/, stored uppercase, unique
  description: string;
  discount: CouponDiscount;
  plan_ids: string[] | null;          // null = every plan
  interval: BillingInterval | null;   // null = any interval; 'annual' = annual subscriptions only
  starts_at: string;
  ends_at: string | null;
  max_redemptions: number | null;     // null = unlimited
  once_per_tenant: boolean;
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CouponRedemption {
  id: string;
  coupon_id: string;
  vendor_id: string;
  plan_id: string;
  billing_interval: BillingInterval;
  discount_piasters: number;
  redeemed_by: string;                // operator
  redeemed_at: string;
}
```

`src/lib/platform/coupons.ts` (pure):

- `normalizeCouponCode(raw)`: strip spaces, uppercase.
- `couponProblem(coupon, { planId, interval, vendorId, now, redemptions })` returns one of `inactive | not_started | ended | plan | interval | exhausted | already_used`, or `null`.
- `discountFor(coupon, listPrice)`: percent → `floor(list × percent / 100)`; fixed → `min(amount, list)`. Always an integer.

**Editing a used coupon:** only the description, `ends_at`, `max_redemptions` (not below current usage) and `is_active` may change. Changing the discount, plans or interval answers 409, to keep the history consistent.

### 6.5 Payment log (extended `PaymentLog`)

```ts
export type PaymentSource = 'manual' | 'gateway';

export interface PaymentLog {
  id: string;
  vendor_id: string;
  amount_piasters: number;           // replaces amount (pounds)
  payment_method: string;            // vodafone_cash | instapay | card | bank_transfer | cash
  status: PaymentStatus;             // pending | completed | failed (unchanged)
  paid_at: string;                   // payment time, or attempt time for a failure
  plan_id: string | null;
  billing_interval: BillingInterval | null;
  period_start: string | null;       // the period the payment covers
  period_end: string | null;
  reference: string | null;          // transfer or wallet reference
  note: string | null;               // failure reason and the like
  source: PaymentSource;             // 'manual' now, 'gateway' for a later webhook
  external_id: string | null;        // gateway transaction id (unique per source, stops webhook replays)
  recorded_by: string | null;        // operator, for manual entries
  created_at: string;
}
```

`PAYMENT_METHOD_LABELS` in `src/lib/constants.ts` gains `bank_transfer` and `cash`; no existing key changes.

**How a gateway slots in without changing the screen:** the webhook creates a `PaymentLog` with `source: 'gateway'` and `external_id`, then calls **the same** `applyPayment()` in `service.ts` that manual entry calls. Table, audit log and status behave identically.

### 6.6 Audit log

```ts
export interface PlatformAuditEvent {
  id: string;
  at: string;
  actor_type: 'operator' | 'system';   // 'system' for scheduled jobs and self-signup later
  actor_id: string | null;
  actor_label: string;                 // operator email at the time, or «النظام»
  action: PlatformAuditAction;         // closed list (§10)
  vendor_id: string | null;
  target_type: 'tenant' | 'plan' | 'coupon' | 'operator' | 'staff' | 'payment' | null;
  target_id: string | null;
  summary: string;                     // readable Arabic sentence (shown in the UI)
  reason: string | null;
  details: Record<string, unknown>;    // before/after of changed fields; never passwords, hashes or tokens
}
```

Repository: `appendAuditEvent` and `getAuditEvents({ vendorId?, actions?, before?, limit })` only. No update or delete function.

### 6.7 Demo data (mock)

A new `src/lib/mockPlatformData.ts`, loaded into the same repository store (store key goes to `V5`):

- Three illustrative plans («أساسية», «نمو», «احترافية») with monthly and annual prices and tiered entitlements. **Prices are for the demo only** (open question 8).
- A subscription for each of the four tenants, matching its current status.
- Two coupons: a percent one for every plan, and a fixed one for annual only, with at least one redemption.
- `mockPayments` converted to `amount_piasters` (200 pounds = `20_000` piasters) with the new fields.
- A few audit events, so the overview is not empty.
- **No seeded operators** (D4).

---

## 7. Screens

### 7.1 Overview (`/admin`, Req 2)

- **KPIs:** active tenants (by effective status), MRR, running trials, activated couriers vs all applicants platform-wide.
- **Status breakdown:** a stacked bar with four counts; each count links to the tenants list filtered by it.
- **"Needs your attention today"** is the heart of the page. Rows nearest first, each with a reason badge:
  - trial ending within 7 days → «+7 days», «convert to paid», «open»;
  - paid period ending within 7 days → «record payment», «open»;
  - stored status not updated past its end (D11) → «mark expired»;
  - a payment failure within 14 days with no completed payment after it → «open billing»;
  - a tenant without an active owner (D13) → «open team».
- Action buttons follow permissions; `support` sees the list without write buttons.
- The queue is computed by a pure `attentionQueue(tenants, subscriptions, payments, supervisors, now)` in `queries.ts`, tested for each of the five reasons (the demo data does not cover all of them).
- **Recent activity:** the last 15 events (new tenants, plan changes, payments, suspensions, coupons), with "view all" to `/admin/activity`.

### 7.2 Tenants list (`/admin/tenants`, Req 3.1)

- **Columns:** select · tenant (logo or initial, name, slug, owner email) · plan (name + monthly/annual badge) · status (`SubscriptionBadge` + "not updated" hint) · ends on (date + days left) · MRR · activated couriers · applicants in the last 30 days · signup date.
- **Search** in name, slug and email. **Filters**: status (`SegmentedControl` with counts) and plan (`Select`). **Sort**: signup date, trial end or MRR.
- **Bulk actions** (`BulkBar` → `ReasonDialog`): extend trial (+7, +14 or +30 days), suspend, reactivate, mark expired. Each tenant is processed separately with its own audit event. The response lists who was processed and who was skipped and why, e.g. «done for 3; skipped 1 because it is not on a trial».
- "New tenant" button opens the wizard (`tenants.manage`).

### 7.3 Tenant detail (`/admin/tenants/[id]`, Req 3.2, 3.3, 6, 7, 9)

**Header:** logo, name, `/v/<slug>` link, status, plan. Actions by permission: change plan · extend or end trial · suspend or reactivate · «view the tenant's dashboard (support)» · edit profile.

**Tabs** (`SegmentedControl`, `?tab=` in the URL):

| Tab | Content |
|---|---|
| `overview` | Profile (read), with an edit button that opens a `Sheet` (name; slug with the D14 warning; color from `THEME_PRESETS` with a `vendorThemeStyle` preview; logo after A3; reason). Usage cards: activated couriers vs the plan limit, applicants this month, payroll volume over the last 4 weeks (payslip count and total net in piasters). Subscription summary |
| `billing` | §7.7 for this tenant |
| `entitlements` | §7.6 |
| `team` | `TeamSupervisor` list (read): name, email, role (`ROLE_META`), owner, status, last sign-in. `staff.emergency` actions: password reset (shown once) and deactivate/reactivate, both through `ReasonDialog`, with a dedicated warning for the owner (D13). **No staff creation** |
| `content` | §7.9 (waits for A1) |
| `activity` | This tenant's events, newest first, paged |

### 7.4 Onboarding wizard (`/admin/tenants/new`, Req 4)

Five steps with a progress indicator, per-step validation, and a `beforeunload` warning while data is unsaved:

1. **Company:** company name; slug (typed by the operator, because transliterating Arabic names is unreliable; availability checked after typing pauses); company email and phone. Then the owner: name, login email (defaults to the company email), phone.
2. **Plan:** cards of non-archived plans; a monthly/annual switch showing the savings percent. Start as a free trial (days default to `plan.trial_days`, editable 0–90) or a paid subscription starting today. Optional coupon code with a live preview (price, discount, net).
3. **Branding:** color (`THEME_PRESETS` or hex, with a preview). The logo field appears after A3; before that, a note says it can be added later from the tenant detail.
4. **Features and limits:** the §7.6 table, prefilled from the plan. Any difference from the plan becomes an override; one mandatory reason field when there is a difference.
5. **Review and create:** full summary, then «create tenant». The success screen shows the owner's email and one-time password once, with a copy button (D16), and links: tenant detail, its public page, «view the tenant's dashboard (support)».

**Server:** `provisionTenant(input, actor)` in `service.ts` revalidates everything, trusting none of the step checks: slug uniqueness, the company email in `vendors`, the owner email in `supervisors`, coupon validity at that moment. It then creates: the tenant (font `Cairo`, default calculator settings 200/15/10/50, the color, status and dates), the subscription, the coupon redemption, the overrides, the owner row (`supervisor_full`, `is_owner: true`, a one-time password, `must_change_password: true`), and the audit events (`tenant.created`, then `coupon.redeemed` and `tenant.entitlement_set` as needed).

- In mock: all validation precedes any write, so no half-created tenant.
- In SQL: one transaction (a `provision_tenant` function or a server-side transaction).
- `actor` accepts `system`, so a later self-signup flow calls the same function.

### 7.5 Plans (`/admin/plans`, Req 5)

One screen in two parts:

1. **Plans table:** name, code, monthly price, annual price with savings percent, trial days, tenant count (active of all), state (active or archived), actions.
2. **Entitlement matrix:** rows are catalogue keys grouped by category, columns are plans. Cells show ✓ or ✕ for features and a number or ∞ for limits, so an operator sees everything each plan unlocks on one screen. A "show archived" toggle.

**Editor** (`/admin/plans/new`, `/admin/plans/[id]`): the fields, plus an entitlement editor using the §7.6 row control.

- On save, if entitlements changed and the plan has tenants: a `ReasonDialog` saying «what N tenants have changes at once».
- A permanent note beside the price fields: «a new price applies to new subscriptions only» (D8).
- Archive and unarchive. Delete per D9; the 409 message suggests archiving.

### 7.6 Tenant features and limits (`entitlements` tab, Req 6)

A table with every catalogue key. Columns: feature · plan value · override · **effective value** (prominent) · source («from plan», «override», «default») · override expires on.

- **Feature:** a three-state `SegmentedControl` (inherited, on, off).
- **Limit:** inherited, a custom number (numeric `Input`), or unlimited.
- Each change goes through `ReasonDialog` with an optional expiry date, then `PUT` or `DELETE` on the key, then an audit event.
- The effective value comes from the same `resolveEntitlements` that `/dashboard` will use later, so what the operator sees is what the tenant gets.

### 7.7 Billing (`billing` tab and the aggregate `/admin/billing`, Req 7)

**Tenant tab:**

- **Subscription card:** plan, interval, price after discount, coupon, effective status, countdown to the trial end or the renewal.
- **Record a payment:**
  - amount: defaults to `price_piasters`, editable, read with `parseEgpToPiasters`;
  - method, payment date, reference;
  - option «extends the subscription by one period (until …)», on by default;
  - effect: status `active` and `subscription_ends_at = addBillingInterval(max(now, current end))`. On a trial, this is the conversion.
- **Record a failure:** amount, method and a mandatory reason. Does not change the status.
- **Adjust the period:** a new end date in either direction, with a reason. Does not change the status; an end in the past makes it "expired, not updated" (D11), so each action has one purpose and one audit entry.
- **Payment history:** `PaymentsTable` with amount, method, status, period, reference, recorded by, date.

**Aggregate page:**

- **KPIs:** collected this month, MRR, failures in 30 days, renewals due within 14 days.
- **Lists:** "renewals soon" (14 days) and "trials ending" (7 days).
- **All payments:** `AdminTable` filtered by status, method, tenant and date range.
- Actions happen on the tenant detail and this page links there, so each action has one home.

### 7.8 Coupons (`/admin/coupons`, Req 8)

- **Table:** code (monospace + copy button), discount («25%» or «500 ج.م»), plans («all» or names), interval (any, monthly, annual), validity window, usage «12 / 50» with a `ProgressBar`, and the derived state (active, inactive, ended, not started, exhausted).
- **Detail** (`/admin/coupons/[id]`): the fields and a redemptions table (tenant, plan, interval, discount, date, operator). The count is read from `coupon_redemptions` directly, not from a stored counter.
- **Form:** the code is normalized to uppercase and checked for uniqueness. The annual-only option is explicit. A fixed note: «the discount lasts for the tenant's subscription on this plan and interval» (D10).

### 7.9 Tenant landing content (`content` tab, Req 9, waits for vendor-cms A1)

- **Read:** the content resolved by vendor-cms `resolveLandingContent`, rendered with the landing components inside `vendorThemeStyle`, with a link to `/v/<slug>`.
- **Emergency edit** (`content.override`): vendor-cms A5's `LandingContentEditor` itself, with an injected save that targets `PUT /api/admin/tenants/[id]/landing-content`.
  - Validation with the same `parseLandingContent`, writes with the same repository function: one `landing_content` field.
  - `ReasonDialog`, and a `tenant.content_overridden` event listing the changed sections.

### 7.10 Tenant staff directory (`/admin/staff`, Req 10)

- **Table:** name, email, tenant (link), role (`ROLE_META`), owner, status, last sign-in, "one-time password pending".
- **Filters:** tenant, role, status, owners only. **Search:** name or email. State in the URL.
- **Row actions:** the `staff.emergency` actions of the team tab, through the same routes.
- Data from a new repository `getAllSupervisors()`, then `withoutStaffCredentials`.

### 7.11 Settings (`/admin/settings`, `operators.manage`)

- **Operators table:** name, email, role, status, last sign-in.
- **Actions:** create an operator (name, email, role → one-time password), change role, deactivate, reset password.
- **Rules:** nobody changes their own role or deactivates themselves, and at least one active `super_admin` must remain (409 otherwise). A reason is required for role and active-flag changes and for password resets.
- A link "change my password" to `/admin/change-password`.

---

## 8. Subscription lifecycle (`src/lib/platform/billing.ts`, pure)

```
  created (trial)                       created (paid)
       │                                     │
       ▼                                     ▼
     trial ── end_trial(convert) / payment ─► active ◄──── payment (extend) ───┐
       │  ▲                                  │  └──────────────────────────────┘
       │  └─ extend_trial                    │ end passes (not updated) → mark_expired
       │                                     ▼
       └── end_trial(no convert) ────────► expired ──── payment (extend) ───► active

  any status ── suspend ──► suspended ── reactivate ──► status derived from the dates
```

| Action | From | Effect |
|---|---|---|
| `extend_trial(days 1–90)` | `trial`, or `expired` with no prior paid period (reopening an ended trial) | `trial`, `trial_ends_at = max(now, trial_ends_at) + days` |
| `end_trial({ convert })` | `trial` | Convert: `active`, period starts now, ends `addBillingInterval(now)`. Otherwise `expired`. Both set `trial_ends_at = now` |
| `change_plan({ plan_id, interval, coupon_code? })` | any except `suspended` | Relocks price and discount on the subscription. Status and dates unchanged (no proration in v1) |
| `adjust_period({ ends_at })` | `active`, `expired` | Changes `subscription_ends_at` only |
| `mark_expired` | stored `trial` or `active` whose effective status is `expired` (not updated) | `expired` |
| `suspend` | `trial`, `active`, `expired` | `suspended` |
| `reactivate` | `suspended` | `trial` if `trial_ends_at` is in the future and there is no paid period; else `active` if `subscription_ends_at` is in the future; else `expired`. Derived from the dates, not stored |
| Completed payment with extension | any except `suspended` | `active`, end = `addBillingInterval(max(now, end))` |

**Pure, tested functions:**

- `effectiveStatus(vendor, now)` → `{ status, stale }`.
- `canTransition(action, vendor, sub, now)` → the refusal reason or `null`.
- `addDays(iso, n)`.
- `addBillingInterval(iso, interval)`: calendar months in UTC, clamped to the month end (31 January + 1 month = 28 or 29 February).
- `mrrPiasters(sub)`, `expectedPaymentPiasters(sub)`.

All amounts are integer piasters, shown with `formatPiasters` and read with `parseEgpToPiasters`.

---

## 9. Support session: the only extension to `/dashboard` (Req 3.3, D12)

**Flow:**

1. **Start from the tenant detail:** «view the tenant's dashboard (support)» opens a `ReasonDialog` with a mandatory reason, then `POST /api/admin/tenants/[id]/impersonate` (`tenants.impersonate`). It logs `tenant.impersonation_started` and sets `ecourier_support` to `createSupportToken(admin.id, vendor.id, admin.password_hash)` (30 minutes, HttpOnly, SameSite=Strict, path=/). The browser then goes to `/dashboard`.
2. **Reading:** `src/lib/staff/session.ts` checks `ecourier_support` before the staff cookie.
   - It verifies the token, then the operator (active, holds `tenants.impersonate`, hash matches), then the tenant.
   - It returns a `StaffSession` with:
     - `supervisor`: a synthetic support principal (`id: 'support-<adminId>'`, name «دعم المنصة», `is_owner: false`, `password_hash: null`);
     - `permissions`: every staff permission **except** `applicants.documents`, so the existing `withoutIdentity` applies: national id masked, no identity images;
     - `impersonation: { admin_id, admin_email, vendor_id, expires_at }`, a new optional field.
   - An invalid or expired token falls back to normal behavior (the staff cookie).
3. **Read-only:** `requireStaff` refuses every method other than GET/HEAD during a support session with 403 `{ error: 'جلسة الدعم للعرض فقط', code: 'support_read_only' }`. **Every** dashboard route passes through it (the wave B smoke test covers them).
4. **Clearly marked:** `(app)/layout.tsx` shows a fixed warning bar at the top: «you are viewing {tenant}'s dashboard as platform support ({email}), read-only, ends {time}», with an «end support session» button that calls `POST /api/admin/impersonation/end` (`tenant.impersonation_ended`) and returns to the tenant detail.
5. **No loop:** the sidebar hides sign-out during a support session, and `/api/staff/logout` also clears the support cookie.

**Tenant-side files that change (all under Req 3.3):**

- `src/lib/staff/session.ts`: reading the support cookie, the `impersonation` field, refusing writes.
- `src/app/dashboard/(app)/layout.tsx`: the bar.
- `src/components/dashboard/DashboardSidebar.tsx`: hiding sign-out; `StaffClientInfo.support`.
- `src/app/api/staff/logout/route.ts`: clearing the support cookie.

---

## 10. Audit log

**Events** (`PLATFORM_AUDIT_ACTIONS` in `src/lib/platform/audit.ts`, each with an Arabic label):

| Group | Events |
|---|---|
| Operators | `operator.signed_in`, `operator.created`, `operator.updated`, `operator.password_reset`, `operator.password_changed` |
| Tenant | `tenant.created`, `tenant.profile_updated`, `tenant.suspended`, `tenant.reactivated`, `tenant.marked_expired`, `tenant.plan_changed`, `tenant.trial_extended`, `tenant.trial_ended`, `tenant.period_adjusted`, `tenant.entitlement_set`, `tenant.entitlement_cleared`, `tenant.content_overridden`, `tenant.impersonation_started`, `tenant.impersonation_ended` |
| Tenant staff | `staff.password_reset`, `staff.deactivated`, `staff.reactivated` |
| Billing | `payment.recorded`, `payment.failed`, `coupon.redeemed` |
| Catalogue | `plan.created`, `plan.updated`, `plan.archived`, `plan.unarchived`, `plan.deleted`, `coupon.created`, `coupon.updated`, `coupon.deactivated` |

**Rules:**

- The event is written by the same service function that performs the action, after the write succeeds, never by the route.
- `details` holds before/after for the changed fields only, and never passwords (clear or hashed), tokens or national ids.
- No update or delete in the repository; in SQL a trigger raises an error on `UPDATE` or `DELETE`.
- Unlimited retention in v1.
- The overview's activity feed leaves out `operator.signed_in`; `/admin/activity` shows everything with filters by group, tenant and operator.

---

## 11. Migration (`supabase/migrations/0006_platform_admin.sql`)

```sql
-- 1. Operators
ALTER TABLE super_admins
  ADD COLUMN name VARCHAR(120) NOT NULL DEFAULT '',
  ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'support',
  ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN last_login_at TIMESTAMP,
  ADD CONSTRAINT super_admins_role_check CHECK (role IN ('super_admin', 'support'));
CREATE UNIQUE INDEX super_admins_email_lower ON super_admins (lower(email));

-- 2. Plans (entitlements JSONB: key → true/false, a number, or null = unlimited)
CREATE TABLE plans (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code VARCHAR(32) NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9-]{2,32}$'),
  name VARCHAR(80) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  currency CHAR(3) NOT NULL DEFAULT 'EGP' CHECK (currency = 'EGP'),
  monthly_price_piasters BIGINT NOT NULL CHECK (monthly_price_piasters >= 0),
  annual_price_piasters BIGINT NOT NULL CHECK (annual_price_piasters >= 0),
  trial_days INTEGER NOT NULL DEFAULT 14 CHECK (trial_days BETWEEN 0 AND 90),
  entitlements JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(entitlements) = 'object'),
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. Coupons and redemptions
CREATE TABLE coupons (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code VARCHAR(24) NOT NULL CHECK (code ~ '^[A-Z0-9][A-Z0-9-]{2,23}$'),
  description TEXT NOT NULL DEFAULT '',
  discount_type VARCHAR(10) NOT NULL CHECK (discount_type IN ('percent', 'fixed')),
  discount_percent INTEGER CHECK (discount_percent BETWEEN 1 AND 100),
  discount_amount_piasters BIGINT CHECK (discount_amount_piasters >= 1),
  plan_ids UUID[],                                     -- NULL = every plan
  billing_interval VARCHAR(10) CHECK (billing_interval IN ('monthly', 'annual')),  -- NULL = any interval
  starts_at TIMESTAMP NOT NULL,
  ends_at TIMESTAMP,
  max_redemptions INTEGER CHECK (max_redemptions >= 1),
  once_per_tenant BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES super_admins(id),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (ends_at IS NULL OR ends_at > starts_at),
  CHECK ((discount_type = 'percent' AND discount_percent IS NOT NULL AND discount_amount_piasters IS NULL)
      OR (discount_type = 'fixed' AND discount_amount_piasters IS NOT NULL AND discount_percent IS NULL))
);
CREATE UNIQUE INDEX coupons_code_unique ON coupons (upper(code));

CREATE TABLE coupon_redemptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  coupon_id UUID NOT NULL REFERENCES coupons(id),
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES plans(id),
  billing_interval VARCHAR(10) NOT NULL CHECK (billing_interval IN ('monthly', 'annual')),
  discount_piasters BIGINT NOT NULL CHECK (discount_piasters >= 0),
  redeemed_by UUID REFERENCES super_admins(id),
  redeemed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX coupon_redemptions_coupon ON coupon_redemptions (coupon_id);
-- once_per_tenant and max_redemptions are checked by service.ts (they depend on coupon columns).

-- 4. Tenant subscription (1:1). Status and dates stay on vendors (D1).
CREATE TABLE vendor_subscriptions (
  vendor_id UUID PRIMARY KEY REFERENCES vendors(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES plans(id),
  billing_interval VARCHAR(10) NOT NULL CHECK (billing_interval IN ('monthly', 'annual')),
  list_price_piasters BIGINT NOT NULL CHECK (list_price_piasters >= 0),
  discount_piasters BIGINT NOT NULL DEFAULT 0 CHECK (discount_piasters >= 0),
  price_piasters BIGINT NOT NULL CHECK (price_piasters >= 0 AND price_piasters = list_price_piasters - discount_piasters),
  coupon_redemption_id UUID REFERENCES coupon_redemptions(id),
  started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  current_period_start TIMESTAMP,
  external_provider VARCHAR(20),
  external_subscription_id VARCHAR(120),
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX vendor_subscriptions_plan ON vendor_subscriptions (plan_id);

-- 5. Entitlement overrides (value JSONB: true/false, a number, or JSON null = unlimited)
CREATE TABLE tenant_entitlement_overrides (
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  key VARCHAR(40) NOT NULL,
  value JSONB NOT NULL,
  reason TEXT NOT NULL,
  expires_at TIMESTAMP,
  created_by UUID REFERENCES super_admins(id),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (vendor_id, key)
);

-- 6. Payment log: integer piasters + billing fields
ALTER TABLE payment_logs
  ADD COLUMN amount_piasters BIGINT,
  ADD COLUMN plan_id UUID REFERENCES plans(id),
  ADD COLUMN billing_interval VARCHAR(10) CHECK (billing_interval IN ('monthly', 'annual')),
  ADD COLUMN period_start TIMESTAMP,
  ADD COLUMN period_end TIMESTAMP,
  ADD COLUMN reference VARCHAR(80),
  ADD COLUMN note TEXT,
  ADD COLUMN source VARCHAR(10) NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'gateway')),
  ADD COLUMN external_id VARCHAR(120),
  ADD COLUMN recorded_by UUID REFERENCES super_admins(id),
  ADD COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;
UPDATE payment_logs SET amount_piasters = ROUND(amount * 100);
ALTER TABLE payment_logs
  ALTER COLUMN amount_piasters SET NOT NULL,
  ADD CONSTRAINT payment_logs_amount_check CHECK (amount_piasters >= 0),
  DROP COLUMN amount;
CREATE UNIQUE INDEX payment_logs_external_unique ON payment_logs (source, external_id) WHERE external_id IS NOT NULL;
CREATE INDEX payment_logs_vendor_paid ON payment_logs (vendor_id, paid_at DESC);

-- 7. vendors.password_hash is unused since 0005; creating a tenant must not need it
ALTER TABLE vendors ALTER COLUMN password_hash DROP NOT NULL;

-- 8. Audit log (append-only). vendor_id has no FK on purpose: history survives a deleted tenant.
CREATE TABLE platform_audit_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actor_type VARCHAR(10) NOT NULL CHECK (actor_type IN ('operator', 'system')),
  actor_id UUID REFERENCES super_admins(id),
  actor_label VARCHAR(255) NOT NULL,
  action VARCHAR(40) NOT NULL,
  vendor_id UUID,
  target_type VARCHAR(20),
  target_id TEXT,
  summary TEXT NOT NULL,
  reason TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX platform_audit_vendor_at ON platform_audit_events (vendor_id, at DESC);
CREATE INDEX platform_audit_at ON platform_audit_events (at DESC);
CREATE FUNCTION platform_audit_append_only() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'platform_audit_events is append-only'; END $$ LANGUAGE plpgsql;
CREATE TRIGGER platform_audit_no_change BEFORE UPDATE OR DELETE ON platform_audit_events
  FOR EACH ROW EXECUTE FUNCTION platform_audit_append_only();

-- 9. No reads with the anon or authenticated keys: these tables are for the server (service role).
--    super_admins (operator password hashes) and payment_logs exist without RLS since 0001; the anon
--    key is public (NEXT_PUBLIC_), so without this any browser could read them once Supabase is
--    connected. Requires the repository to use the service role key on the server. RLS for the
--    remaining tables belongs to production-guardrails (Task 5).
ALTER TABLE super_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupon_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendor_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_entitlement_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_audit_events ENABLE ROW LEVEL SECURITY;

-- 10. One permissive "legacy" plan (takes nothing away from any tenant) and a subscription for every
--     existing tenant. Real plans are created in the UI; the migration does not decide pricing.
INSERT INTO plans (code, name, monthly_price_piasters, annual_price_piasters, trial_days, entitlements)
VALUES ('legacy', 'الباقة الحالية', 20000, 200000, 7, '{}'::jsonb);
INSERT INTO vendor_subscriptions (vendor_id, plan_id, billing_interval, list_price_piasters, discount_piasters, price_piasters, current_period_start)
SELECT v.id, p.id, 'monthly', p.monthly_price_piasters, 0, p.monthly_price_piasters,
       CASE WHEN v.subscription_status = 'trial' THEN NULL ELSE v.created_at END
FROM vendors v CROSS JOIN plans p
WHERE p.code = 'legacy'
ON CONFLICT (vendor_id) DO NOTHING;
```

`0004` stays reserved for vendor-cms wave A; `0006` does not depend on it.

---

## 12. File map

**New:**

| File | Content |
|---|---|
| `src/lib/platform/permissions.ts` (+ `__tests__`) | Roles → permissions, `PLATFORM_ROLE_META` |
| `src/lib/platform/session.ts` | §4.4 |
| `src/lib/platform/client.ts` | `adminErrorMessage` (401 → `/admin/login?next=`), `signOutAdmin` |
| `src/lib/platform/bootstrap.ts` | §4.2 |
| `src/lib/platform/entitlements.ts` (+ `__tests__`) | Catalogue, resolution, parsing (pure) |
| `src/lib/platform/entitlements-server.ts` | `getTenantEntitlements`, `planLimitResponse` |
| `src/lib/platform/billing.ts` (+ `__tests__`) | §8 (pure) |
| `src/lib/platform/coupons.ts` (+ `__tests__`) | §6.4 (pure) |
| `src/lib/platform/rules.ts` (+ `__tests__`) | Slug (3–40, `[a-z0-9-]`, reserved: `admin`, `api`, `dashboard`, `ecourier`, `support`, `www`); plan, coupon and operator input; reason (5–300); operator password |
| `src/lib/platform/queries.ts` (+ `__tests__`) | Parsing, filtering, sorting, paging of the tenant, staff and payment lists; `attentionQueue` (pure) |
| `src/lib/platform/audit.ts` | Event list and labels (pure) |
| `src/lib/platform/service.ts` | Every write: `provisionTenant`, `changeTenantStatus`, `changeSubscription`, `applyPayment`, `setEntitlementOverride`, … + the event |
| `src/lib/mockPlatformData.ts` | §6.7 |
| `src/app/admin/(auth)/…`, `src/app/admin/(console)/…` | §5.1 |
| `src/app/api/admin/**` | §5.2 |
| `src/components/admin/…` | `AdminSidebar`, `table/*`, `ReasonDialog`, `TenantsTable`, `TenantHeader`, `tenant/*` (tabs), `EntitlementsEditor`, `PlanMatrix`, `PlanForm`, `CouponForm`, `PaymentsTable`, `RecordPaymentForm`, `onboarding/*`, `StaffDirectory`, `OperatorsManager`, `AttentionQueue`, `ActivityFeed`, `CredentialsHandoff` |
| `supabase/migrations/0006_platform_admin.sql` | §11 |
| `scripts/smoke-admin.mjs` | §13 |

**Changed:**

- `src/types/index.ts`: `SuperAdmin`, `PlatformRole`, `PlatformOperator`, `Plan`, `BillingInterval`, `VendorSubscription`, `Coupon`, `CouponRedemption`, `PlatformAuditEvent`, `PaymentLog`.
- `src/lib/repository.ts`: Platform section, store key `V5`, `getAllSupervisors`.
- `src/lib/mockData.ts`: `mockPayments` in piasters.
- `src/lib/security/signing.ts`: operator and support tokens.
- `src/lib/constants.ts`: extra payment methods.
- `.env.example`: the two bootstrap variables.
- `src/app/admin/*`: today's files moved and replaced; `VendorActions.tsx` and, once split, `AdminView.tsx` deleted.
- The four dashboard files in §9.
- Docs: README and `.kiro/steering/{product,security,structure}.md` (new text in English).

---

## 13. Testing and verification

1. **Unit (`node --test`, added to `test:payroll`):**
   - Platform permission matrix.
   - Entitlement resolution: override before plan before default; expired overrides ignored; `null` = unlimited; unknown keys ignored; `parse` refuses a wrong type for each key.
   - Billing: every `effectiveStatus` case; `addBillingInterval` at month ends and leap years; MRR rounding; every allowed and refused transition.
   - Coupons: every refusal reason; `discountFor` floors and caps; outputs are integers.
   - Rules: slug, reserved words, plan and coupon input.
   - Queries: filtering, sorting and paging are deterministic; `attentionQueue` covers its five reasons.
   - Signing: operator and support tokens are not accepted as staff or portal tokens and vice versa; tenant mismatch; expiry; hash change.
2. **tsc + lint + build** without errors.
3. **Smoke test** `scripts/smoke-admin.mjs` against `npm run dev` with the bootstrap variables, creating a `support` operator during the run:
   - 401 for every `/api/admin/*` route without a session.
   - 403 for `support` on every write; 2xx or a validation 4xx for `super_admin`.
   - A tenant staff cookie does not open `/api/admin` (401), and an operator cookie does not open dashboard routes except through a support session.
   - Support session: `/dashboard` answers 200 with the bar; every write through the dashboard API answers 403; documents answer 403; national ids are masked; the session ends after `end`.
   - Every high-impact action adds an event readable from `GET /api/admin/audit`.
   - Every amount in responses is an integer.
   - No hash in any response.
   - Tenant status changes (the §3 regression) work through the new route.
4. **Manual (RTL, desktop and mobile):**
   - Every screen with the keyboard alone: `/` for search, `Tab` through table controls, `Escape` to clear a selection.
   - The wizard end to end, then signing in as the new owner on `/dashboard/login`.
   - Every `ReasonDialog`.
   - A full support session.

---

## 14. Out of scope, known weak behavior, open questions

**Out of scope** (from the brief, and what the design implies):

- Payment gateway and webhook (the shape is ready in §6.5).
- Dunning.
- Self-signup (`provisionTenant` accepts `system`).
- Entitlement enforcement in `/dashboard` (`getTenantEntitlements` is ready).
- Enforcing the effect of suspension (D19).
- Tax invoices and the Egyptian Tax Authority e-invoicing system.
- Proration.
- Coupon duration.
- Old-slug redirects.
- Sending email.
- Payments CSV export.
- Multiple currencies.

**Known weak behavior:**

- During a support session, write buttons in `/dashboard` still show and fail with a 403 message. Hiding them is a follow-up using `staff.support`.
- In mock mode, operators created in Settings are lost on restart; the bootstrap account comes back.
- Expired subscriptions stay "not updated" until an operator marks them, or until a scheduled job exists.
- Changing a plan's entitlements applies at once to all its tenants; intended, with a confirmation showing the count.

**Open questions** (approved defaults in parentheses):

1. `PaymentLog` change (§2-1). (Approved)
2. Companion table instead of `Vendor` fields (D1); `vendors.password_hash` nullable. (Approved)
3. The support session touches 4 `/dashboard` files, read-only, without identity documents (§9). (Approved)
4. May the platform deactivate a tenant owner (D13)? (Yes, with a warning)
5. Minimal suspension enforcement (block staff sign-in, close the application form) in this spec, or a follow-up (D19)? (Follow-up)
6. Operator sessions last 12 hours; **TOTP 2FA** for operators is recommended as the first task after this spec, built with `node:crypto`, no packages. (Next task)
7. Coupon duration (once vs repeating): deferred. (The discount lasts for the plan and interval)
8. Real plan prices: illustrative in mock; one `legacy` plan in SQL. (Real plans are created in the UI)
9. The bootstrap variables go in `.env`, added by the owner; no password is written to any file. (Yes)
