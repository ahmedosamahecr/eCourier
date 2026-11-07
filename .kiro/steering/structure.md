---
inclusion: always
---

# بنية المشروع

```
src/
├── app/                    # Next.js App Router
│   ├── admin/               # الوحدة 1: بوابة سوبر أدمن
│   ├── dashboard/            # الوحدة 2: لوحة تحكم الشركة + Kanban CRM (تتطلب جلسة فريق)
│   │   ├── (auth)/           # login, change-password — بلا sidebar وبلا جلسة
│   │   └── (app)/            # layout يستدعي requireStaffPage(); page, pipeline, payroll (الوحدة 5), settings
│   ├── v/[slug]/              # الوحدة 3: صفحة التقديم العامة
│   │   ├── track/             # الوحدة 4: بوابة متابعة المتقدم
│   │   └── portal/            # الوحدة 6: بوابة المندوب (PWA)
│   └── api/                   # Route handlers (أغلفة رفيعة فوق repository.ts؛ كل مسار داشبورد يبدأ بـ requireStaff)
│       ├── staff/              # login / logout / password لجلسة الفريق
│       ├── supervisors/        # إدارة الفريق (team.manage)
│       ├── projects/ branches/ services/
│       ├── payroll/
│       └── portal/
├── components/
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
│   └── security/
│       ├── password.ts             # scrypt من node:crypto
│       ├── password-rules.ts
│       ├── rate-limit.ts
│       └── signing.ts              # توقيع الروابط المؤقتة، مفتاحه APP_SECRET
└── types/index.ts                 # كل الأنواع المشتركة (Applicant, Project, Payslip...)

supabase/migrations/               # 0001_init, 0002_identity_documents, 0003_projects_payroll, 0005_supervisor_roles
scripts/smoke-rbac.mjs             # اختبار دخاني للصلاحيات ضد السيرفر المحلي
.kiro/
├── settings/mcp.json              # MCP servers (context7, github, git مفعّلين؛ باقي معطّل)
├── steering/                       # هذا المجلد
└── specs/production-guardrails/   # خطة production-readiness المعتمدة (Task 1 من 5)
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
