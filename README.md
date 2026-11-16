# eCourier

An integrated SaaS platform for Delivery Service Providers (DSPs) to manage courier recruitment and onboarding. It includes dedicated application pages, a Kanban-based CRM, a super-admin console, and an applicant tracking portal.

The UI identity uses the supplied eCourier route-e master artwork, centralized light/dark tokens, Lexend for Latin, and Alexandria for Arabic. The interface is fully Arabic and RTL by default.

---

## 📦 Local development

```bash
npm install
npm run dev
```

Then open `http://localhost:3000`.

| Route | Description |
|---|---|
| `/` | The platform website: home, features, pricing, customers, about, FAQ, contact, terms, and privacy. Content is edited from `/admin/website`; see below. |
| `/admin` | Platform console for the SaaS owners (sign-in required; see "Platform console" below). |
| `/dashboard` | Company dashboard — overview. |
| `/dashboard/pipeline` | Kanban board for managing applicants (drag and drop). |
| `/dashboard/payroll` | Weekly payroll: enter each courier's weekly data, publish payslips, record payments, and export payout sheets as CSV. |
| `/dashboard/settings` | Calculator, tenant identity/logo, editable application-page content and order, zones, team, projects/branches, and optional services. |
| `/v/fast-delivery` | Public application page: income calculator and a four-step form that reads the national ID and accepts document uploads. |
| `/v/fast-delivery/track` | Applicant tracking portal: application stage, supervisor, and missing-document uploads. |
| `/v/fast-delivery/portal` | Courier portal (PWA): weekly payslips, services, payout method, and documents. |

Demo data is seeded automatically: a company named "Fast Delivery Company" with 18 applicants across all statuses, a team of 5 members, 4 service zones, an "Amazon Now" project with two branches, and two payslips for each activated courier.

Demo applicant tracking password: `1234`.

Demo courier portal account: username `amz1014`, password `demo1234` (courier: Wael Mahmoud).

### Company team sign-in (`/dashboard/login`)

The company dashboard requires authentication. The password for all demo accounts is `demo1234`. In `mock` mode only, the login page displays the demo accounts so you can select one with a click.

| Email | Role | Access |
|---|---|---|
| `owner@fastdelivery.eg` | Owner — full access | Everything, including team management. |
| `hoda@fastdelivery.eg` | Full access | Everything, including team management. |
| `mahmoud@fastdelivery.eg` | Activation | Applicants and their documents, activation and rejection, and courier portal accounts. |
| `sara@fastdelivery.eg` | Recruitment | Applicants and their documents through the training stage; no activation or rejection permissions. |
| `omar@fastdelivery.eg` | Accounting | Payroll, payout sheets, and services; no access to applicant data. |

Roles are translated into named permissions in `src/lib/staff/permissions.ts`. Every Route Handler under `/api` checks its permissions independently through `requireStaff()` (`src/lib/staff/session.ts`) — authorization does not rely on middleware. Hiding UI elements based on roles is only a usability improvement; actual protection is enforced at the route level.

```bash
npm test                      # Runs every src/**/__tests__ suite (node --test; no additional packages)
node scripts/smoke-rbac.mjs   # RBAC smoke test against npm run dev on :3000 (401/403, tenant isolation, and no passwords in responses)
```

### Tenant website and platform enforcement

Each tenant manages its `/v/[slug]` application website from `/dashboard/settings`:

- **Appearance:** Company name, byte-sniffed JPEG/PNG/WebP logo, and theme color. Saved values appear immediately on the application page, tracking portal, courier portal, and dashboard navigation.
- **Page content:** Hero text, feature cards, steps, FAQ, up to three custom plain-text sections, section visibility, and ordering. The application form cannot be hidden. Raw HTML is not accepted.
- **Live calculator:** The public income calculator uses the tenant's saved calculator settings.

Platform subscription status is enforced at every server boundary. Expired or suspended tenants cannot sign in, use an existing dashboard/portal session, submit or track applications, or expose their public tenant page.

Plan features and limits are checked in Route Handlers, not merely hidden in the UI. These include payroll/export, courier portal, optional services, custom branding, active couriers, staff, zones, and active projects. Limit checks and writes share one optimistic transaction, preventing concurrent requests from exceeding a limit. Platform support sessions remain read-only and can inspect a suspended tenant.

### Platform console (`/admin`)

`/admin` is the console for the people who operate the SaaS; `/dashboard` is a delivery company's own panel. The two never share a session.

1. Add the first operator to `.env` (quote the password if it contains `#` or `$`, otherwise `.env` may truncate it):

   ```bash
   PLATFORM_BOOTSTRAP_EMAIL=you@example.com
   PLATFORM_BOOTSTRAP_PASSWORD="a-long-password-2026"
   ```

2. Restart `npm run dev` and sign in at `http://localhost:3000/admin/login`. There are no seeded operators and no credentials in the code. Add more operators from `/admin/settings`; each receives a one-time password and must change it at first sign-in.

| Screen | Description |
|---|---|
| `/admin` | Overview: active tenants, MRR, trials, couriers; tenants by status; items requiring attention today; and recent activity. |
| `/admin/tenants` | Search, filter by status and plan, sort, and bulk extend trials / suspend / reactivate tenants. |
| `/admin/tenants/new` | Onboarding wizard: profile, plan, branding, entitlements, and review; creates the owner with a one-time password. |
| `/admin/tenants/[id]` | Single-page view of profile, plan and billing, usage, staff (reset password, deactivate), content, audit log, and "view as tenant". |
| `/admin/tenants/[id]/entitlements` | Per-tenant overrides: inherited, enabled, or disabled, with the resolved value and its explanation. |
| `/admin/plans` · `/admin/coupons` | Plans with monthly and annual prices and entitlements; discount coupons with live usage data. |
| `/admin/billing` | Manual payments across tenants, renewals, and trials ending soon (no payment gateway yet). |
| `/admin/staff` · `/admin/activity` | All tenants' staff in one table; the complete append-only audit log. |

Roles: `super_admin` can do everything. `support` has read access to everything and can open a 30-minute, read-only support session on a tenant's actual `/dashboard`. Every `/api/admin` route checks permissions independently (`requireAdmin` in `src/lib/platform/session.ts`), and every write is audited with its reason.

```bash
node scripts/smoke-admin.mjs  # Console smoke test against npm run dev on :3000; reads the bootstrap credentials from .env
```

### Platform website and its editor (`/` and `/admin/website`)

The public website at `/` and `/<page>` is rendered from published content; none of its text is hardcoded. Operators edit it at `/admin/website`:

- **Pages:** The home page, built-in pages (which can be hidden but have fixed URLs), and custom pages (create, rename, change the URL, or delete). Reorder pages with the arrows and choose which ones appear in the menu.
- **Sections:** 14 types: hero, page header, client logos, features, steps, product showcase, numbers, pricing, testimonials, FAQ, call to action, contact form, long text, and image with text. Add sections from the library; edit every text, button, and link; hide, move, duplicate, or delete them. List items (logos, cards, questions, etc.) can be added, reordered, and removed in the same way.
- **Images:** JPEG, PNG, or WebP, up to 5 MB (SVG is not supported): client logos, site logo, and section images.
- **Settings:** Brand, header buttons, announcement bar, footer columns, contact details, social links, and default SEO.
- **Draft, preview, and publish:** Every edit is saved as a draft. Preview it inside the editor at desktop, tablet, and phone widths, or in a separate tab. Publishing makes it live and retains the last 20 versions. Restoring copies a version into the draft; discarding removes unpublished edits.
- **Requests:** Contact-form submissions arrive at `/admin/website/leads` with statuses (new, contacted, closed). New requests also appear as a direct alert on `/admin` and a live sidebar badge that refreshes every 30 seconds without returning lead details. Same-origin only, limited to 5 submissions per IP per hour, with a honeypot field. Email notifications are not implemented yet.

Prices come from the live plans in `/admin/plans`, and hero metrics are counted from the platform; only their labels are editable content. `super_admin` can edit and publish (`site.manage`); `support` can read everything. Publishing, discarding, restoring, and changing request statuses are audited.

In local mock mode, content, requests, and images are stored in `.data/site/` (`content.json`, `leads.json`, `media/`). With `NEXT_PUBLIC_DATA_SOURCE=supabase`, the editor uses `site_documents`, `site_versions`, `site_leads`, and the public `site-media` bucket. Published content, catalogue plans, and live metrics bypass Next.js's persistent cache, so a saved price or published update appears on the next request. Set `NEXT_PUBLIC_SITE_URL` to the public address so sitemap, canonical, and share links use it.

Seed content (testimonials, metrics, contact details, terms, and privacy policy) is sample content and must be replaced before launch.

```bash
node scripts/smoke-site.mjs   # Website and editor smoke test against npm run dev on :3000; republishes the initial content at the end
```

### Deployment and database changes

The private GitHub repository is `aohijazi/eCourier`. Because the Vercel GitHub App cannot access this private repository from the new Vercel team, `.github/workflows/deploy.yml` performs the same workflow through the Vercel CLI: every push first runs TypeScript, ESLint, and unit tests. The `main` branch builds a production deployment, verifies its root URL, and then promotes it to the production domain. Other branches create verified preview deployments. Failed checks are never promoted.

Before any push:

```bash
npm run verify                # TypeScript, ESLint, and unit tests; do not push if this fails
```

Database migrations are intentionally separate from a Git push. This checkout is linked to the Supabase project `rxfsihfddvjyzzmbjupg`; the wrapper refuses to run if the local link points anywhere else. Before pushing code that depends on a new file under `supabase/migrations/`:

```bash
npm run db:push:dry           # Show pending migrations without changing the database
npm run db:push               # Apply them to the linked eCourier database
```

The local Supabase link is stored under the ignored `supabase/.temp/`. On a new checkout, authenticate with the eCourier Supabase account and run:

```bash
supabase link --project-ref rxfsihfddvjyzzmbjupg
```

Never commit `.env*`, `.vercel/`, Supabase CLI state, database dumps, or backup exports. The service-role key is named `SUPABASE_SERVICE_ROLE_KEY` and is server-only; it must never use a `NEXT_PUBLIC_` prefix.

The Supabase Free plan has no backups. Export every application table and every object in both Storage buckets before a migration, or periodically while the trial is running:

```bash
npm run db:backup             # Writes a timestamped, sensitive, git-ignored folder under backups/
```

`GET https://ecourier.vercel.app/api/health` performs a real database query without returning any row or configuration. `.github/workflows/keepalive.yml` calls it every three days to keep the Free project active. The endpoint is also suitable for an external uptime monitor.

---

## 🪪 National ID and documents

The 14-digit Egyptian national ID is parsed as the applicant types in the application form (`src/lib/egypt/national-id.ts`):

| Digits | Meaning | Behavior |
|---|---|---|
| 1 | Century (`2` = 1900s, `3` = 2000s) | Any other value is rejected immediately. |
| 2–7 | Date of birth (`YYMMDD`) | Date and age are displayed. Invalid or future dates are rejected, as are applicants under 18. |
| 8–9 | Birth governorate | Displayed using the governorate lookup table (`88` = outside Egypt). |
| 13 | Gender (odd = male) | Displayed. |
| 14 | Check digit (mod-11) | A mismatch produces a **warning only**, because the algorithm is not officially published. |

The server parses the ID again in `POST /api/applicants` and stores `birth_date`, `gender`, and `governorate_code` itself; it does not trust values supplied by the browser. Arabic-Indic digits (٠١٢) and mobile numbers in `+20` format are accepted.

Documents (`src/lib/documents.ts`):

| Document | Required | Date |
|---|---|---|
| National ID card (front and back) | At application | — |
| Driving license | Before activation (not required for bicycles) | Expiration; warning 30 days before expiry. |
| Criminal record certificate | Before activation | Issue date. |

- The browser re-encodes images as JPEG (maximum dimension: 2560px, with EXIF/GPS data removed). The server verifies file types from their bytes (JPEG/PNG/WebP/PDF, up to 8 MB) and strips image metadata again (`src/lib/uploads/`).
- Files are never served through public URLs. `/api/files/[fileId]` accepts only short-lived signed links (`src/lib/security/signing.ts`; key comes from `APP_SECRET`).
- After signing in, couriers can upload and replace documents through the tracking portal (two-hour signed session). Every upload creates an internal note for the team. The team can upload and preview documents from the applicant's Kanban profile.
- Storage currently uses server memory with the demo data (`src/lib/storage.ts`). To migrate to Supabase Storage (private bucket), rewrite only the four functions in that module. The schema is in `supabase/migrations/0002_identity_documents.sql`.

---

## 💰 Projects, branches, and payroll

**Projects and branches** (`/dashboard/settings?tab=projects`): A project is the client (for example, Amazon Now) and has default accounting terms. A branch belongs to a service zone and can inherit the project's terms or define its own. The team assigns couriers to a project and branch and changes their zone from the applicant's Kanban profile ("Work" section).

**Pay terms** (`PayTerms`): An optional daily rate paid for each day with orders, plus a commission for daytime orders and a different commission for nighttime orders (the branch defines the daytime window). All monetary values are stored as integer piasters (`100 = EGP 1`) to avoid floating-point accumulation errors (`src/lib/money.ts`).

**Week definition:** Sunday through Saturday, identified by the Sunday date (`week_start`). Each courier has one payslip per week. The payslip stores a snapshot of the terms used at calculation time (`terms_snapshot`), so changing branch terms later does not affect previously saved weeks.

**Manual weekly entry** is currently available at `/dashboard/payroll`. Its fields are designed to match a future Excel import:

| Field | Meaning |
|---|---|
| `applicant_id` / application code | Courier. |
| `week_start` | Week's Sunday, `YYYY-MM-DD`. |
| `date`, `day_orders`, `night_orders` | For each day: orders within and outside the daytime window. |
| `tips`, `distance`, `client_bonus`, `company_bonus`, `other` (+ `other_note`) | Weekly amounts in EGP. |
| `deductions[]` (`label`, `amount`, `reason`) | Itemized deductions. |

**Payslip lifecycle:** `draft` (team only) → `published` (visible to the courier as "Pending payment") → `paid` (locked). Editing after publication is allowed and appears to the courier as "Updated". Paid payslips can be reopened with a written reason. The payout sheet (`/api/payroll/weeks/[weekStart]/payout-sheet`) groups published payslips by payout method (Vodafone Cash, InstaPay, cash, bank).

**Optional services** (health insurance, emergency fund, etc.) are configured by the team with a weekly fee. Couriers can subscribe or cancel from the portal. A change applies to the current week if its payslip has not yet been published; otherwise, it applies from the following week. Fees are copied into the payslip when it is saved (`service_fees`).

The calculation engine is in `src/lib/payroll/engine.ts` (pure functions with no imports, runnable under `node --test`), validation rules are in `rules.ts`, and operations are in `service.ts`. The Supabase schema is in `supabase/migrations/0003_projects_payroll.sql`.

## 📱 Courier portal (PWA)

The team creates a portal account from the applicant profile ("Portal account" section): a company-unique username (`^[a-z0-9][a-z0-9._]{3,23}$`) and a one-time, 10-character password that is displayed only once. The courier changes the password on first sign-in. Passwords are stored using scrypt from `node:crypto` (`src/lib/security/password.ts`).

The session uses a signed, 30-day `HttpOnly` cookie (`createPortalToken` in `src/lib/security/signing.ts`). Its signature includes a password hash, so changing the password logs out all other devices. The older tracking portal (application code + mobile number + password) remains available for applicants who have not been activated and displays a link to the courier portal for users who have an account.

Tabs:

- **Home:** Latest payslip, pending payment, and notifications about new or updated payslips.
- **Earnings:** All published and paid payslips with details: days, line items, deductions, and payout method.
- **Services:** Subscribe or cancel optional services.
- **My account:** Personal details, payout method, documents, change password, and sign out.

PWA: Each company has a manifest using its own theme color (`/v/[slug]/portal/manifest.webmanifest`), with icons in `public/icons/`. `public/sw.js` is scoped to `/v/` and caches build assets and icons only; it does not intercept `/api/` or page requests. It displays an "Offline" screen when the network is unavailable. The install prompt appears on the home page (Chrome/Edge through `beforeinstallprompt`; Safari displays "Add to Home Screen" instructions).

> Set `APP_SECRET` (at least 32 characters) in `.env.local` before deployment. Without it, a random key is generated on every run, and all portal sessions expire whenever the server restarts.

---

## 🏗️ Architecture

```text
src/
├── app/                    # Next.js App Router
│   ├── (site)/              # Platform website: / and /[slug], rendered from published content
│   ├── sitemap.ts robots.ts # Visible website pages; crawlers are kept out of /admin, /dashboard, /api
│   ├── admin/               # Module 1: Platform console (operator session required)
│   │   ├── (auth)/          # login, change-password (no sidebar, no session)
│   │   ├── (console)/       # overview, tenants (+ new, [id], [id]/entitlements), plans, coupons, billing, staff, activity, settings, website (+ leads)
│   │   └── (preview)/       # website/preview/[[...slug]]: website draft without console navigation
│   ├── dashboard/           # Module 2: Vendor Dashboard + Kanban CRM (team session required)
│   │   ├── (auth)/          # login, change-password (no sidebar, no session)
│   │   └── (app)/            # overview, pipeline, payroll (Module 5), settings — layout calls requireStaffPage()
│   ├── v/[slug]/            # Module 3: Public Landing Page
│   │   ├── track/           # Module 4: Applicant Tracking Portal
│   │   └── portal/           # Module 6: Courier Portal (PWA): login, home, earnings, services, account
│   └── api/                 # Route handlers (thin wrappers over repository.ts)
│       ├── admin/           # Platform console: operators, tenants, subscriptions, payments, entitlements, plans, coupons, support sessions, site editor
│       ├── site/            # Public: website images (GET media/[id]) and contact requests (POST leads)
│       ├── staff/           # Team login/logout/password (signed cookie session)
│       ├── supervisors/     # Team members: create (one-time password), edit, roles, deactivate, reset password
│       ├── projects/ branches/ services/ # Projects, branches, optional services (team)
│       ├── payroll/         # Payslips, status actions, week data, payout-sheet CSV
│       └── portal/          # Courier login/logout/password, subscriptions, payout method
├── components/
│   ├── admin/               # Platform console: table kit, tenants table, tenant sections, onboarding wizard, attention queue, editors
│   │   └── site/            # Website editor: pages, sections, schema-driven fields, settings, preview frame, versions, leads
│   ├── site/                # Website renderers: one per section type, header, footer, pricing, contact form
│   ├── brand/               # Supplied eCourier logo variants and branded loading
│   ├── ui/                  # Design-system primitives (Button, Card, Badge, Alert, Input, Pattern…)
│   ├── dashboard/           # Kanban board, applicant drawer, settings panels, projects/services managers
│   ├── payroll/             # Payroll page, week entry sheet, payslip lines, pay-terms editor
│   ├── portal/              # Courier portal shell, navigation, login, payslip cards, services, account
│   ├── landing/             # Tenant application page, tracking UI, schema-driven content editor renderers
│   └── documents/           # Document list, previews, lightbox, upload panel (team + applicant)
├── lib/
│   ├── repository.ts        # ⭐ Data access layer — switch between mock and Supabase here
│   ├── mockData.ts          # Seeded demo data (Arabic, valid synthetic national IDs)
│   ├── calculator.ts        # calculateWeeklyEarnings() / generateAppCode()
│   ├── money.ts             # Integer piasters ↔ text (formatPiasters, parseEgpToPiasters)
│   ├── payroll/             # engine.ts (pure calculation), rules.ts (validation), service.ts, format.ts, payout-sheet.ts
│   ├── portal/              # Courier session (cookie), paths, data readers, subscription rules
│   ├── staff/               # Team session (requireStaff / requireStaffPage), roles → permissions, team validation
│   ├── platform/            # Console: operator session (requireAdmin), audited services, pure billing/entitlement/coupon/onboarding rules
│   ├── landing/             # Tenant landing defaults, validation, section order, and visible navigation
│   ├── site/                # Website CMS: types, section schemas, validator, link rules, operations, seed (pure); store, media, service (server)
│   ├── branding/            # Tenant logo storage (served by GET /api/vendors/[id]/logo)
│   ├── egypt/               # national-id.ts (parse + live preview), mobile.ts, digits.ts
│   ├── applicant-rules.ts   # Validation messages shared by the form and API
│   ├── documents.ts         # Document types, requirements per vehicle, expiry statuses
│   ├── documents-server.ts  # Signed document views + one checked upload
│   ├── uploads/             # Size limits, magic-byte sniffing, metadata stripping, browser helpers
│   ├── storage.ts           # Private file storage (in-memory today; replace with a private bucket)
│   ├── security/            # HMAC signing (file links, tracking + portal sessions), scrypt passwords, failure limiter
│   ├── supabaseClient.ts    # Lazy Supabase client (used once configured)
│   └── utils.ts
└── types/
    └── index.ts             # Shared TypeScript types mirroring the DB schema

public/
├── icons/                   # Portal PWA icons (192, 512, maskable, Apple touch)
└── sw.js                    # Portal service worker (scope /v/; assets only, never /api/)

supabase/
└── migrations/
    ├── 0001_init.sql                     # Full Postgres schema (7 tables)
    ├── 0002_identity_documents.sql       # Derived identity columns, uniqueness, governorates, document index
    ├── 0003_projects_payroll.sql         # Projects, branches, pay terms, payslips, services, subscriptions, portal accounts
    ├── 0005_supervisor_roles.sql         # Team roles, is_active/is_owner, dashboard passwords, unique login email
    ├── 0006_platform_admin.sql          # Operators, audit log, plans, subscriptions, overrides, coupons, payments in piasters
    ├── 0007_site_cms.sql                 # Website content, versions, leads, and public marketing media
    ├── 0008_server_only_rls.sql          # Server-only RLS and the private identity/logo bucket
    ├── 0009_audit_vendor_id_text.sql     # Current prefixed tenant IDs plus future UUID strings
    ├── 0010_repository_state.sql         # Versioned, optimistic-CAS persistence for the repository contract
    ├── 0011_rate_limits.sql              # Shared HMAC-keyed login and lead limits
    ├── 0012_atomic_rate_limit.sql        # Atomic increments under concurrent failures
    ├── 0013_site_document_initializer.sql # Primary-consistent first CMS read
    ├── 0014_repository_state_initializer.sql # Primary-consistent first repository read
    └── 0015_vendor_landing_content.sql   # Normalized tenant landing-content/logo columns

scripts/
├── backup-supabase.mjs                  # Sensitive local export of all tables and Storage objects
├── db-push.mjs                          # Refuses every project ref except eCourier
├── smoke-rbac.mjs                       # Permission smoke test against a running dev server
├── smoke-admin.mjs                      # Platform console smoke test against a running dev server
└── smoke-site.mjs                       # Website and editor smoke test against a running dev server

.data/                                   # Git-ignored mock storage that survives restarts (site/: content, leads, media)
```

### Repository pattern (data access layer)

Every page reads and writes through `src/lib/repository.ts`. In `mock` mode, it uses the original process-local demo data, which a production server refuses to serve (see "Production guardrails"). In `supabase` mode, every operation uses `repository_state`, a versioned JSONB document. Writes use compare-and-swap so one Vercel Function cannot silently overwrite another Function's changes.

Platform operators, the audit trail, and the website CMS use dedicated tables, while files use Supabase Storage. This is appropriate for the current production trial. Splitting `repository_state` into normalized tables is the next scaling step, but is not required for durable data today.

### Supabase connection

The current project is `rxfsihfddvjyzzmbjupg` in Frankfurt. On a new checkout:

```bash
supabase login
supabase link --project-ref rxfsihfddvjyzzmbjupg
npm run db:push:dry
npm run db:push
```

Browser roles have no table policies, and the privileges of `anon` and `authenticated` are revoked. Only server Route Handlers use `SUPABASE_SERVICE_ROLE_KEY`.
Because every query uses that key,
tenant isolation is enforced by this code, not by RLS: a new handler must compare the row's
`vendor_id` with the session's own vendor (`requireStaff`, `requireStaffApplicant`).

### Production guardrails

A production server fails closed rather than fall back to the demo data, whose passwords are
published above:

- `next start` and a Vercel production build refuse to run unless `NEXT_PUBLIC_DATA_SOURCE=supabase`
  with `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` set, and `APP_SECRET` is at least
  32 characters (`next.config.mjs`). `ALLOW_DEMO_DATA=1` opts out, for a deliberate local demo only.
- The in-memory store throws on first use in production for the same reason
  (`assertDemoDataAllowed`, `src/lib/supabaseServer.ts`).
- A real database is seeded with the plan catalogue only (`createProductionSeed`); demo tenants,
  staff, applicants and payslips never enter it.
- Rate-limit keys use the address the platform proxy reports (`x-vercel-forwarded-for`, `x-real-ip`,
  or the last `x-forwarded-for` entry), so a client cannot rotate the header to reset its budget.
- `isSameOriginRequest` compares the Origin against `NEXT_PUBLIC_SITE_URL` when it is set, so a
  forged `x-forwarded-host` cannot widen the check.
- Every response carries `Content-Security-Policy` (framing, base, form targets, plugins),
  `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy`.
- Remaining scaling work, unchanged by these guardrails: `repository_state` is still one JSONB
  document for all tenants, so concurrent writers retry (8 attempts) and every read loads the whole
  document. Splitting it into the normalized tables is the next step.

---

## 🎨 Design system (eCourier)

Colors are defined as CSS variables in `src/app/globals.css` and read by `tailwind.config.ts`. The color palette is closed: colors outside it (for example, `bg-red-500`) will not be generated. Use these tokens only.

**Core semantic colors:**

| Token | Value | Usage |
|---|---|---|
| `background` / `card` / `muted` / `border` | Cloud `#EEF1F7` / White `#FFFFFF` / `#F0F2F8` / `#E2E7F0` | Adaptive page, card, muted, and decorative-line surfaces. |
| `control` | Light `#74849F`; dark `#5875A5` | Enabled control boundaries with at least 3:1 contrast. |
| `navy` / `foreground` | Route Navy `#14284B` / Ink `#0B1B33` | Fixed navy shells and readable light-theme text. |
| `brand` | Dispatch Orange `#FF7A1A` (`brand-strong` `#B24A00`) | Primary light-theme actions and highlights. |
| `teal` | Active Teal `#0FA594` | Verification and live states. |
| `success` / `warning` / `danger` / `info` | `#12935F` / `#B77900` / `#D9363E` / `#2F6FEB` | Accepted / review / rejected / new-request semantics. |
| `primary` | Platform orange in light mode and `#6C97F0` in dark mode; tenant pages use the tenant color | Action color for buttons, focus, and selection. |

Each status color has a `-soft` (background) and `-strong` (text with 4.5:1 contrast against the background) variant.

Applicant stages: New = `info`, Under review = `warning`, Documents required = `urgent` (orange), Training and interview = `teal`, Activated = `success`, Rejected = `danger` (`src/lib/constants.ts`).

Tenant application and portal roots use `vendorThemeProps(vendor.theme_color)` (`src/lib/utils.ts`). The helper preserves the tenant action color while providing separate accessible light/dark foreground, boundary, and focus roles.

Typography uses Lexend for Latin text and numerals and Alexandria for Arabic. RTL content resolves Alexandria first; isolated LTR content resolves Lexend first.

| Token | Size / weight | Usage |
|---|---|---|
| `text-display` | 44 / 800 | Main page titles (`text-h1` on mobile). |
| `text-h1` | 32 / 700 | Section and page headings, and large numbers. |
| `text-h2` | 24 / 700 | Subheadings. |
| `text-h3` | 18 / 700 | Card titles. |
| `text-body` | 16 / 400 | Body text, buttons, and fields. |
| `text-small` | 14 / 400 | Secondary text and tables. |
| `text-caption` | 12 / 600 | Badges, labels, and details. |
| `text-numeric` | 22 / 700 | Monetary amounts. |

The remaining foundation uses a 4px spacing grid, canonical 8/12/20px and pill radii, adaptive shadows, 150ms interactions, and 200ms cards (`src/lib/motion.ts`). Supported breakpoints are `sm` 640, `lg` 1024, and `xl` 1280; there is no `md` breakpoint. Interactive touch targets are at least 44px.

`<Logo />` in `src/components/brand/Logo.tsx` selects the exact supplied horizontal, stacked, icon, or wordmark SVG in color, reversed, black, or white. It preserves aspect ratio and clear space, uses an LTR wrapper, and never recolors artwork with CSS filters. `<Wordmark />` remains only as a compatibility adapter.

**Backgrounds:** `<Pattern />` supports `route`, `dots`, `grid`, `chevron`, `parcel`, and `tape`. Use only one pattern per page, with low contrast behind text.

Direction: **RTL** by default (`dir="rtl" lang="ar"`).

---

## 🧮 Income calculation logic

```ts
function calculateWeeklyEarnings(shiftsPerDay, daysPerWeek, settings) {
  const totalShifts = shiftsPerDay * daysPerWeek;
  const baseSalary = totalShifts * settings.base_shift_rate;
  const orderBonus = totalShifts * settings.avg_orders_per_shift * settings.per_order_bonus;
  const peakBonus = daysPerWeek * settings.peak_hour_bonus;
  return { baseSalary, orderBonus, peakBonus, totalWeekly: baseSalary + orderBonus + peakBonus };
}
```

Implemented in `src/lib/calculator.ts` and used by the interactive income calculator on the application page.

---

## 🛠️ Tech stack

Next.js 14 (App Router) · React 18 · TypeScript · Tailwind CSS · Framer Motion · `@dnd-kit` (Kanban drag and drop) · `lucide-react` · Supabase (integration-ready)
