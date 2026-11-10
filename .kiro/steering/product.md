---
inclusion: always
---

# eCourier (DeliveryFlow-SaaS) — المنتج

منصة SaaS عربية (RTL بالكامل) لشركات التوصيل المصرية (DSPs) — إدارة توظيف وتفعيل مناديب
التوصيل، باستخدام Next.js 14.2.5 (App Router) + React 18.3.1 + TypeScript 5.5.4.

## الهوية البصرية
- **eCourier route-e identity** uses the supplied master artwork, centralized light/dark tokens, Lexend for Latin, and Alexandria for Arabic.
- واجهة عربية RTL بالكامل — أي مكوّن جديد لازم يُختبر بـ RTL، مش LTR.

## الوحدات الستة (Modules)
| المسار | الوحدة |
|---|---|
| `/` · `/[slug]` | The platform's own marketing website, rendered from published CMS content |
| `/admin` | بوابة سوبر أدمن (إدارة كل الشركات/الـ vendors) |
| `/admin/website` | Website editor: pages, sections, images, settings, draft preview, publish, versions, contact requests |
| `/dashboard` | لوحة تحكم الشركة |
| `/dashboard/pipeline` | Kanban لإدارة المتقدمين (Drag & Drop) |
| `/dashboard/payroll` | المرتبات الأسبوعية (إدخال، نشر، تسجيل الدفع، تصدير CSV) |
| `/dashboard/settings` | إعدادات الحساب، المناطق، المشرفين، المشاريع والفروع |
| `/v/[slug]` | صفحة التقديم العامة لكل شركة |
| `/v/[slug]/track` | بوابة متابعة المتقدم |
| `/v/[slug]/portal` | بوابة المندوب (PWA) — تقفيلات أسبوعية، خدمات، حساب |

## Current data source (production)
- Production and Preview run with `NEXT_PUBLIC_DATA_SOURCE=supabase` against the single eCourier
  project `rxfsihfddvjyzzmbjupg` in Frankfurt. The current trial uses synthetic data only.
- `src/lib/repository.ts` persists its complete contract in the versioned `repository_state` JSONB
  row with optimistic compare-and-swap. Operators/audit and website CMS use dedicated tables;
  private documents/logos use `private-files`, marketing media uses `site-media`.
- Every application table has RLS enabled and grants no access to `anon` or `authenticated`; only
  server code may use `SUPABASE_SERVICE_ROLE_KEY` through `src/lib/supabaseServer.ts`.
- `.kiro/specs/production-guardrails/requirements.md` remains the broader hardening plan. Its
  critical signing and Secure-cookie subset is implemented; request envelopes and full CI
  characterization remain separate follow-up work.
- Migrations `0001` through `0015` are applied. Run `npm run db:push:dry` before every future push
  that adds a migration and `npm run db:backup` before risky database work.

## حسابات تجريبية جاهزة
- بوابة المتابعة: كود `1234` لأي متقدم تجريبي.
- بوابة المندوب: `amz1014` / `demo1234`.
- لوحة الشركة (`/dashboard/login`) — كلمة المرور لكل الحسابات `demo1234`:
  `owner@fastdelivery.eg` (المالك، صلاحية كاملة) · `hoda@fastdelivery.eg` (صلاحية كاملة) ·
  `mahmoud@fastdelivery.eg` (التفعيلات) · `sara@fastdelivery.eg` (التوظيف) ·
  `omar@fastdelivery.eg` (الحسابات). صفحة الدخول تعرضها في وضع `mock` فقط.

## هوية الفريق والصلاحيات (RBAC)
- كل صفحات `/dashboard` ومسارات API الخاصة بها تتطلب جلسة فريق: كوكي `ecourier_staff`
  موقّعة بـ HMAC (`src/lib/staff/session.ts`)، نفس نمط بورتال المندوب.
- الأدوار الأربعة (`accounts`, `activations`, `recruiter`, `supervisor_full`) تُترجم إلى
  صلاحيات مسمّاة في `src/lib/staff/permissions.ts`؛ المسارات تطلب صلاحية لا دورًا.
- مالك الشركة صف `Supervisor` بعلم `is_owner`؛ لا يُعطَّل ولا يُحذف ولا يُخفَّض.
- `/admin` has its own operator sign-in now; see "Platform console" below.

## Tenant application website integration (`/dashboard` → `/v/[slug]`)
- `/dashboard/settings` edits the tenant's company name, private-storage logo, theme color,
  calculator values and plain-text landing content. The public application page, applicant tracking
  and courier portal read the same persisted `Vendor` on every request.
- `landing_content` controls hero text, feature cards, steps, FAQ, up to three custom sections and
  visible section order. `apply` is mandatory; no field accepts HTML. Invalid stored content falls
  back to characterized defaults.
- Platform suspension/expiry closes staff login, existing dashboard sessions, public application
  and tracking pages, and courier portal login/sessions. Read-only platform support still works.
- Plan feature gates are enforced in Route Handlers for payroll/export, courier portal, optional
  services, landing CMS and custom branding. Limits on active couriers, active staff, service zones
  and active projects are checked in the same optimistic transaction as creation/reactivation.

## Platform console (`/admin`)
Two separate surfaces: `/dashboard` is a delivery company's (tenant's) own panel; `/admin` is ours,
for the people who run the SaaS. They share no session: a staff cookie never opens `/api/admin`,
and an operator cookie never opens dashboard routes.
- **Sign-in:** `/admin/login`. The first `super_admin` comes from `PLATFORM_BOOTSTRAP_EMAIL` and
  `PLATFORM_BOOTSTRAP_PASSWORD` in `.env` (quote the password if it contains `#` or `$`). No seeded
  operators, no credentials in code; more operators are added from `/admin/settings` with a
  one-time password.
- **Roles:** `super_admin` (everything) and `support` (reads everything, opens a read-only support
  session). Permissions are named in `src/lib/platform/permissions.ts`.
- **Screens:** overview, tenants list and detail, onboarding wizard (`/admin/tenants/new`), per-tenant
  entitlements, plans, coupons, billing, cross-tenant staff, activity log, operators. Spec:
  `.kiro/specs/platform-admin-panel/` (`screens.md` wins over `design.md`).
- **Commercial terms** live in `vendor_subscriptions`, never on `Vendor`, so they do not reach the
  tenant's browser. Payments are recorded by hand; there is no payment gateway yet.
- **Not built yet:** platform-side oversight of tenant landing content and TOTP 2FA for operators.

## Platform website and CMS (`/`, `/admin/website`)
Our own sales website (not the tenants' `/v/[slug]` pages). Spec: `.kiro/specs/platform-website-cms/`.
- **Content model:** one JSON document: global settings plus ordered pages, each an ordered list of
  sections from a library of 14 types. Every type declares its fields once in `src/lib/site/schema.ts`;
  the validator, the editor form and the renderers all read that schema. New section types go there.
- **Pages:** home (cannot be hidden or deleted), built-in pages (hideable, fixed slug), custom pages
  (create, rename, re-slug, delete). Slugs avoid `RESERVED_PAGE_SLUGS` (`admin`, `dashboard`, `v`, …).
- **Draft and publish:** every edit changes the draft; `/admin/website/preview` renders it; publish
  makes it live and keeps the last 20 versions. Restore copies a version into the draft; discard
  resets the draft to the live content. Every write carries `draft_revision` (409 when stale).
- **Live data stays live:** pricing reads the non-archived plans, the hero numbers are counted from
  the platform; content holds only their labels. Never retype prices into content.
- **Roles:** `super_admin` edits and publishes (`site.manage`); `support` reads (`platform.view`).
- **Lead visibility:** new contact requests appear in `/admin`, in a live sidebar badge (30-second
  count-only poll), and in `/admin/website/leads`; changing a status refreshes the badge.
- **Storage:** Supabase mode uses `site_documents`, `site_versions`, `site_leads` and the public
  `site-media` bucket. Local mock mode alone uses `.data/site/`. Published content and live plans
  use `noStore()`, so a publish or price edit is visible on the following request.
- **Seed content is sample text** (testimonials, numbers, contact details, terms, privacy) that the
  owner must replace before launch.
- **Not built yet:** e-mail or WhatsApp notification of new contact requests, drag-and-drop ordering
  (arrows today), scheduled publishing, an English version of the website.

## ملاحظة أمنية ثابتة
المشروع يعالج بيانات حساسة فعليًا: الرقم القومي المصري (14 رقم)، صور الهوية، بيانات
الرواتب. أي تعامل مع هذه البيانات (قراءة، تخزين، أو ربط بأدوات AI/MCP) يجب أن يتبع
القواعد في `security.md`.
