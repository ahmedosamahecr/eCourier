---
inclusion: always
---

# بنية المشروع

```
src/
├── app/                    # Next.js App Router
│   ├── admin/               # الوحدة 1: بوابة سوبر أدمن
│   │   ├── (auth)/           # login, change-password: no sidebar, no session
│   │   └── (console)/        # layout calls requireAdminPage(); overview, tenants (+ new, [id], [id]/entitlements), plans, coupons, billing, staff, activity, settings
│   ├── dashboard/            # الوحدة 2: لوحة تحكم الشركة + Kanban CRM (تتطلب جلسة فريق)
│   │   ├── (auth)/           # login, change-password — بلا sidebar وبلا جلسة
│   │   └── (app)/            # layout يستدعي requireStaffPage(); page, pipeline, payroll (الوحدة 5), settings
│   ├── v/[slug]/              # الوحدة 3: صفحة التقديم العامة
│   │   ├── track/             # الوحدة 4: بوابة متابعة المتقدم
│   │   └── portal/            # الوحدة 6: بوابة المندوب (PWA)
│   └── api/                   # Route handlers (أغلفة رفيعة فوق repository.ts؛ كل مسار داشبورد يبدأ بـ requireStaff)
│       ├── admin/              # platform console routes; each starts with requireAdmin / requireAdminTenant
│       ├── staff/              # login / logout / password لجلسة الفريق
│       ├── supervisors/        # إدارة الفريق (team.manage)
│       ├── projects/ branches/ services/
│       ├── payroll/
│       └── portal/
├── components/
│   ├── admin/                 # platform console: kit.tsx + table-styles.ts, TenantsTable, tenant/, onboarding/TenantWizard, AttentionQueue, AuditList
│   ├── brand/                 # شعار eCourier (نص فقط، بلا صور)
│   ├── ui/                     # مكوّنات التصميم الأساسية (Button, Card, Badge...)
│   ├── dashboard/               # لوحة Kanban، أدراج المتقدمين، لوحات الإعدادات
│   └── payroll/
├── lib/
│   ├── egypt/national-id.ts     # تحقق الرقم القومي
│   ├── documents.ts              # قواعد ملفات الهوية/الفيش الجنائي
│   ├── money.ts                  # عمليات القرش integer (لا floating point)
│   ├── storage.ts                # تخزين حالي في ذاكرة السيرفر → Supabase Storage لاحقًا
│   ├── repository.ts              # طبقة الوصول للبيانات (mock أو Supabase)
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
│   │   ├── permissions.ts, entitlements.ts, billing.ts, coupons.ts, rules.ts, queries.ts, onboarding.ts, audit.ts  # pure, tested
│   │   ├── session.ts              # ecourier_admin cookie, 12h; requireAdmin / requireAdminTenant / requireAdminPage
│   │   ├── service.ts, tenants.ts, catalog.ts, support.ts  # every write, each followed by an audit event
│   │   └── __tests__/
│   ├── branding/logo.ts           # tenant logo storage, served by GET /api/vendors/[id]/logo
│   └── security/
│       ├── password.ts             # scrypt من node:crypto
│       ├── password-rules.ts
│       ├── rate-limit.ts
│       └── signing.ts              # توقيع الروابط المؤقتة، مفتاحه APP_SECRET
└── types/index.ts                 # كل الأنواع المشتركة (Applicant, Project, Payslip...)

supabase/migrations/               # 0001_init, 0002_identity_documents, 0003_projects_payroll, 0005_supervisor_roles, 0006_platform_admin
scripts/smoke-rbac.mjs             # اختبار دخاني للصلاحيات ضد السيرفر المحلي
scripts/smoke-admin.mjs            # platform console smoke test against the local server
.kiro/
├── settings/mcp.json              # MCP servers (context7, github, git مفعّلين؛ باقي معطّل)
├── steering/                       # هذا المجلد
└── specs/
    ├── production-guardrails/     # خطة production-readiness المعتمدة (Task 1 من 5)
    └── platform-admin-panel/      # platform console: requirements, design, screens (wins), tasks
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
- Tailwind breakpoints are `sm` (640), `lg` (1024) and `xl` (1280) only (Sekka); `md:` classes produce
  no CSS.
- A table's horizontal scroll wrapper is `relative overflow-x-auto`: without `relative`, absolutely
  positioned `sr-only` cells escape the clip and widen the whole RTL page.
- Number inputs take `lang="en"`: on the Arabic page Chromium renders their value in Arabic-Indic
  digits, while the rest of the UI shows Western digits.
