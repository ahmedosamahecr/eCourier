---
inclusion: always
---

# بنية المشروع

```
src/
├── app/                    # Next.js App Router
│   ├── (site)/              # platform website: layout (announcement, header, footer), page.tsx (/), [slug]/ (other pages)
│   ├── sitemap.ts, robots.ts # visible website pages; disallow /admin, /dashboard, /api/
│   ├── admin/               # الوحدة 1: بوابة سوبر أدمن
│   │   ├── (auth)/           # login, change-password: no sidebar, no session
│   │   ├── (console)/        # layout calls requireAdminPage(); overview, tenants (+ new, [id], [id]/entitlements), plans, coupons, billing, staff, activity, settings, website (+ leads)
│   │   └── (preview)/        # website/preview/[[...slug]]: the draft with the public renderers, no console chrome
│   ├── dashboard/            # الوحدة 2: لوحة تحكم الشركة + Kanban CRM (تتطلب جلسة فريق)
│   │   ├── (auth)/           # login, change-password — بلا sidebar وبلا جلسة
│   │   └── (app)/            # layout يستدعي requireStaffPage(); page, pipeline, payroll (الوحدة 5), settings
│   ├── v/[slug]/              # الوحدة 3: صفحة التقديم العامة
│   │   ├── track/             # الوحدة 4: بوابة متابعة المتقدم
│   │   └── portal/            # الوحدة 6: بوابة المندوب (PWA)
│   └── api/                   # Route handlers (أغلفة رفيعة فوق repository.ts؛ كل مسار داشبورد يبدأ بـ requireStaff)
│       ├── admin/              # platform console routes; each starts with requireAdmin / requireAdminTenant (admin/site/: the website editor)
│       ├── site/               # public: media/[id] (website images), leads (contact requests)
│       ├── health/             # public GET: no-row Postgres liveness query, no-store
│       ├── staff/              # login / logout / password لجلسة الفريق
│       ├── supervisors/        # إدارة الفريق (team.manage)
│       ├── projects/ branches/ services/
│       ├── payroll/
│       └── portal/
├── components/
│   ├── admin/                 # platform console: kit.tsx + table-styles.ts, TenantsTable, tenant/, onboarding/TenantWizard, AttentionQueue, AuditList
│   │   └── site/               # website editor: SiteEditor (status, pages, versions), PageEditor (sections, page settings, PreviewFrame), FieldsEditor (schema-driven), SettingsEditor, LeadsTable
│   ├── site/                  # website renderers: sections.tsx (one per section type), SiteFrame, SiteHeader, PricingPlans, ContactForm, primitives
│   ├── brand/                 # canonical supplied eCourier artwork and branded loading
│   ├── ui/                     # مكوّنات التصميم الأساسية (Button, Card, Badge...)
│   ├── dashboard/               # dashboard views + LandingContentEditor (tenant website CMS)
│   └── payroll/
├── lib/
│   ├── egypt/national-id.ts     # تحقق الرقم القومي
│   ├── documents.ts              # قواعد ملفات الهوية/الفيش الجنائي
│   ├── money.ts                  # عمليات القرش integer (لا floating point)
│   ├── storage.ts                # private-files Supabase bucket in production; process memory in mock mode
│   ├── supabaseServer.ts         # server-only service-role client; never import from a Client Component
│   ├── repositoryState.ts        # versioned JSONB snapshot + optimistic compare-and-swap across Functions
│   ├── repository.ts             # one contract: mock memory or durable repository_state; operators/audit use dedicated tables
│   ├── payroll/                   # محرك الحساب + الخدمة + الاختبارات
│   │   ├── engine.ts               # حساب نقي بلا imports
│   │   ├── rules.ts, format.ts, payout-sheet.ts, service.ts
│   │   └── __tests__/
│   ├── portal/                    # جلسة وبيانات بوابة المندوب
│   │   ├── session.ts              # كوكي HttpOnly موقّع، 30 يوم
│   │   ├── data.ts, paths.ts, subscriptions.ts
│   ├── staff/                     # جلسة فريق الشركة وصلاحياته
│   │   ├── permissions.ts          # الأدوار → الصلاحيات (نقي بلا imports، مُختبَر)
│   │   ├── session.ts              # كوكي ecourier_staff 7 أيام؛ requireStaff / requireStaffApplicant / requireStaffPage
│   │   ├── team-rules.ts           # تحقق بيانات أعضاء الفريق (مشترك بين المتصفح والسيرفر)
│   │   └── client.ts               # معالجة 401/403 في المتصفح، تسجيل الخروج
│   ├── platform/                  # platform console (operators, tenants, billing, catalogue)
│   │   ├── permissions.ts, entitlements.ts, entitlements-server.ts, tenant-access.ts, billing.ts, coupons.ts, rules.ts, queries.ts, onboarding.ts, audit.ts  # pure rules + server gates
│   │   ├── session.ts              # ecourier_admin cookie, 12h; requireAdmin / requireAdminTenant / requireAdminPage
│   │   ├── service.ts, tenants.ts, catalog.ts, support.ts  # every write, each followed by an audit event
│   │   └── __tests__/
│   ├── branding/logo.ts           # tenant logo storage, served by GET/POST/DELETE /api/vendors/[id]/logo
│   ├── landing/                   # tenant landing defaults, validation, section order/navigation, tests
│   ├── site/                      # platform website CMS
│   │   ├── types.ts, schema.ts, validate.ts, links.ts, markup.ts, operations.ts, seed.ts, read.ts, render.ts  # pure (browser and server)
│   │   ├── store.ts, media.ts      # Supabase CMS tables/site-media in production; .data/site in mock mode
│   │   ├── service.ts, http.ts, public.ts  # revision checks, publish/discard/restore, leads; editor answers; published/draft readers
│   │   └── __tests__/
│   └── security/
│       ├── password.ts             # scrypt من node:crypto
│       ├── password-rules.ts
│       ├── rate-limit.ts           # HMAC-keyed Supabase counters in production; process map in mock mode
│       ├── runtime.ts              # production-mode and Secure-cookie decisions
│       └── signing.ts              # temporary links and sessions; APP_SECRET fails closed in production
└── types/index.ts                 # كل الأنواع المشتركة (Applicant, Project, Payslip...)

supabase/migrations/               # 0001-0015: schema, CMS, server-only RLS, repository state, shared limits, tenant content
scripts/backup-supabase.mjs        # export every app table and Storage object to ignored backups/
scripts/db-push.mjs                # migration guard pinned to the eCourier project ref
scripts/smoke-rbac.mjs             # اختبار دخاني للصلاحيات ضد السيرفر المحلي
scripts/smoke-admin.mjs            # platform console smoke test against the local server
scripts/smoke-site.mjs             # website and editor smoke test against the local server
.github/workflows/deploy.yml       # verify, prebuilt deploy, explicit HTTP checks, then production promotion
.github/workflows/keepalive.yml    # database health query every three days for the Free plan
.data/                             # mock mode only; git-ignored local website content and media
.kiro/
├── settings/mcp.json              # MCP servers (context7, github, git مفعّلين؛ باقي معطّل)
├── steering/                       # هذا المجلد
└── specs/
    ├── production-guardrails/     # خطة production-readiness المعتمدة (Task 1 من 5)
    ├── platform-admin-panel/      # platform console: requirements, design, screens (wins), tasks
    └── platform-website-cms/      # platform website and its editor: requirements, design, tasks
```

## قواعد تسمية وتنظيم
- API routes = أغلفة رفيعة فقط فوق `repository.ts` — المنطق الفعلي في `lib/`.
- أي منطق حساب جديد (رواتب، عمولات) يُكتب في `lib/payroll/` بدون imports خارجية إن
  أمكن، على نمط `engine.ts`.
- بيانات المندوب الحساسة (`password_hash`, `portal_password_hash`, `national_id`,
  `documents`) **يجب** أن تُشال بدالة متخصصة (مثل `toPortalApplicant()` في
  `lib/portal/session.ts`) قبل أي إرجاع للمتصفح — لا ترجعها كـ object كامل أبدًا.
- أعضاء الفريق (`Supervisor`) يمرّون على `withoutStaffCredentials()` قبل أي رد؛ المكوّنات
  العميلة تستقبل `TeamSupervisor` و`StaffClientInfo` فقط.
- Platform console writes go through the `lib/platform/` services, never straight from a route to
  `repository.ts`, so each one is validated and audited in one place.
- A Server Component passes only serializable props to a client component. Shared table class names
  live in `components/admin/table-styles.ts` (importing them from the `'use client'` `kit.tsx` hands
  the server a client reference, not a string), and money KPIs use `MoneyKpiCard` from `kit.tsx`
  because a `format` function cannot cross that boundary.
- Tailwind breakpoints are `sm` (640), `lg` (1024) and `xl` (1280) only; `md:` classes produce
  no CSS.
- A table's horizontal scroll wrapper is `relative overflow-x-auto`: without `relative`, absolutely
  positioned `sr-only` cells escape the clip and widen the whole RTL page.
- Number inputs take `lang="en"`: on the Arabic page Chromium renders their value in Arabic-Indic
  digits, while the rest of the UI shows Western digits.
- A new website section type is added in one place, `lib/site/schema.ts` (its fields), plus one
  renderer in `components/site/sections.tsx` and a sample in `lib/site/seed.ts`; the validator and
  the editor form follow the schema without changes.
- Relative times and dates in a client component that is server-rendered go through `ClientTime`
  (`components/ui/ClientTime.tsx`): the clock and the time zone differ between the server render and
  hydration, and a mismatch makes React re-render the whole boundary.
- URL state that only the client reads (editor page and tab) is updated with
  `window.history.replaceState`, which Next 14.1+ syncs with `useSearchParams`; `router.replace`
  would re-render the server page on every click.
- Tenant suspension and plan access are checked in server code, never only in navigation. Feature
  routes use `requireStaff(..., { entitlements: [...] })`; limit checks plus writes use
  `withRepositoryWrite()` for one optimistic transaction. Tenant content is plain text validated by
  `lib/landing/content.ts`, and `apply` can never be hidden.
