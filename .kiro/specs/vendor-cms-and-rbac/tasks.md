# Tasks: Vendor Landing CMS + Supervisor RBAC

> المرجع: `design.md` (أرقام الأقسام بين قوسين). الموجتان مستقلتان؛ أي منهما تُنفَّذ أولًا.
> بعد كل مهمة: `npx tsc --noEmit` و`npm run lint` بلا أخطاء. لا حزم جديدة. لا floating point في أي مبلغ.
> أي مسار يُرجع `Supervisor` يمرّ على `withoutStaffCredentials`؛ أي `Applicant` على `withoutCredentials`.

---

## الموجة A — محتوى صفحة الشركة (CMS)

- [x] A1. نموذج المحتوى والافتراضيات والتحقق (3.1–3.3)
  - `src/types/index.ts`: `LandingIcon`, `LandingFeature`, `LandingStep`, `LandingFaq`, `LandingCustomSection`, `LandingSectionKey`, `LandingContent`; و`Vendor.landing_content?: LandingContent | null`, `Vendor.logo_file_id?: string | null`.
  - `src/lib/landing/defaults.ts`: `DEFAULT_LANDING_CONTENT` بالنصوص الحالية حرفيًا من `LandingSections.tsx` (hero paragraph, `features`, `steps`, `faqs`, عناوين الأقسام)، `sections_order = ['calculator','why','how','apply','faq']`.
  - `src/lib/landing/content.ts`: الحدود، `LANDING_ICONS`, `parseLandingContent`, `resolveLandingContent`, `navLinksFor`.
  - `src/lib/landing/__tests__/content.test.ts` + إضافة الـ glob إلى `test:payroll` في `package.json`. تشغيل `npm run test:payroll`.
  - _Requirements: A2, A3_

- [x] A2. الرندر من البيانات في `/v/[slug]` (3.4)
  - `src/components/landing/landing-icons.tsx`: `LANDING_ICON_COMPONENTS`.
  - `LandingSections.tsx` renders schema content through `LandingHero`, `WhyJoinUs`, `HowItWorks`,
    `FaqSection` and `CustomSection`; `LandingHeader`/`LandingFooter` receive visible navigation.
    `src/app/v/[slug]/page.tsx` renders calculator, content and mandatory application sections in
    `sections_order`, with `whitespace-pre-line` for multiline text.
  - تحقق: شركة بلا `landing_content` تعطي نفس الصفحة بصريًا (لقطتان قبل/بعد على `/v/fast-delivery`)؛ روابط الهيدر تتبع الأقسام الظاهرة.
  - _Requirements: A2, A3_

- [x] A3. مسارات الشعار وwhitelist تعديل الشركة (3.5–3.6)
  - `src/lib/uploads/limits.ts`: `MAX_LOGO_BYTES`.
  - `src/app/api/vendors/[id]/logo/route.ts`: GET (عام، cache immutable، nosniff) / POST (multipart → `processUploadedFile` → رفض PDF → `putFile` → حذف القديم) / DELETE.
  - `src/app/api/vendors/[id]/route.ts`: إعادة كتابة PATCH بالـ whitelist (`company_name`, `theme_color`, `calculator_settings`, `landing_content`) ورفض غيرها بـ `400 {error, field}`.
  - إن كانت الموجة B مكتملة: `requireStaff(req, 'vendor.settings')` + `params.id === session.vendor.id` وإلا 404. وإلا يُترك بلا حارس ويُغطّى في B3.
  - تحقق بسكربت/`curl`: رفض `subscription_status`، رفض SVG وPDF، GET يعرض الصورة بعد الرفع و404 بعد الحذف.
  - _Requirements: A1_

- [x] A4. لوحة الهوية في تبويب المظهر (3.7)
  - `SettingsPanels.tsx`: the appearance panel edits the company name and color, uploads/removes a
    byte-sniffed logo, and previews unsaved identity changes.
  - `TenantBrandMark.tsx` renders the logo with one initials fallback in landing, tracking, portal
    and dashboard surfaces.
  - تحقق يدوي: PNG شفاف يُرفع ويظهر فورًا على `/v/[slug]`؛ الإزالة تعيد النص.
  - _Requirements: A1_

- [ ] A5. محرر محتوى الصفحة — تبويب `content` (3.7)
  - Implemented: full text/list/custom-section editing, visibility/order arrows, saved/dirty state,
    reset, validation, and saved-page preview. Remaining: replace arrows with dnd-kit and render the
    selected unsaved section through the exact public renderer inside the editor.
  - `src/components/dashboard/LandingContentEditor.tsx`: `saved`/`draft`/`dirty`؛ قائمة الأقسام القابلة للترتيب بـ `@dnd-kit/sortable` (مقبض، إظهار/إخفاء، حذف المخصّص، إضافة قسم ≤ 3، Hero ثابت، `apply` لا يُخفى)؛ نماذج Hero/لماذا نحن/كيف تبدأ/الأسئلة/المخصّص مع منتقي أيقونات وعدّادات أحرف وأخطاء `error.field`.
  - المعاينة الحيّة للقسم المختار من `draft` داخل `vendorThemeStyle` بعنوان "معاينة غير محفوظة".
  - شريط الإجراءات: حفظ (`PATCH landing_content`)، تراجع، إعادة الافتراضي (confirm)، "معاينة الصفحة" + تحذير دائم عند `dirty`.
  - `settings/page.tsx` + `SettingsView`: التبويب `content` وتحقق `?tab=`.
  - تحقق يدوي RTL (موبايل/سطح مكتب): ترتيب بالسحب وبلوحة المفاتيح، إخفاء قسم وتأكيد اختفائه ورابطه، حفظ ومطابقة `/v/[slug]`.
  - _Requirements: A2, A3, A4_

- [x] A6. Migration وتوثيق الموجة A (3.8)
  - `supabase/migrations/0015_vendor_landing_content.sql` (the production sequence had already passed 0004).
  - `README.md` + `.kiro/steering/structure.md` (مجلد `lib/landing/`، المحرر).
  - commit: `feat(cms): editable landing content, logo and company name`.

---

## الموجة B — هوية الفريق والصلاحيات (RBAC)

- [x] B1. النموذج والصلاحيات والتوقيع (2.1–2.3)
  - `src/types/index.ts`: `SupervisorRole`, حقول `Supervisor` الجديدة، `TeamSupervisor`.
  - `src/lib/staff/permissions.ts` (نقي) + `src/lib/staff/__tests__/permissions.test.ts` + glob في `test:payroll`.
  - `src/lib/security/signing.ts`: `createStaffToken`/`staffTokenSubject`/`verifyStaffToken` بنطاق `staff`؛ اختبارات في `src/lib/security/__tests__/` (توكن البورتال ≠ توكن الفريق).
  - `src/lib/repository.ts`: `withoutStaffCredentials`, `getSupervisorById`, `getSupervisorByEmail`, `updateSupervisor`, `setSupervisorPassword`, `recordStaffLogin`, توقيع `addSupervisor` الجديد، و`getXById` الناقصة للمشاريع/الفروع/الخدمات/المناطق/القسائم.
  - `src/lib/mockData.ts`: صف المالك `s-000` + أدوار s-001..s-004 + `hashPassword(DEMO_STAFF_PASSWORD)` (2.10).
  - `src/lib/http/json.ts`: `unauthorized()`, `forbidden()`.
  - _Requirements: B1_

- [x] B2. الجلسة وصفحات الدخول (2.2، 2.6)
  - `src/lib/staff/session.ts`: `requireStaff` (same-origin لغير GET → جلسة → صلاحية)، `requireStaffPage`, cookies, `hasPermission`.
  - `src/app/api/staff/{login,logout,password}/route.ts` مع محدّدات الفشل ورسالة فشل واحدة.
  - نقل محتوى `src/app/dashboard/` إلى `src/app/dashboard/(app)/` (layout, template, loading, page, pipeline, payroll, settings) — الـ URLs لا تتغير؛ `(app)/layout.tsx` يستدعي `requireStaffPage()`.
  - `src/app/dashboard/(auth)/layout.tsx`, `login/page.tsx` (تحقق `next`), `change-password/page.tsx`.
  - تحقق: بلا كوكي `/dashboard` → login؛ دخول `demo1234` بكل حساب؛ `next` خارجي يُرفض؛ تغيير كلمة المرور يُسقط جلسة تبويب آخر.
  - _Requirements: B2_

- [x] B3. حراسة كل Route Handler وعزل المستأجر (2.4–2.5)
  - تطبيق الجدول 2.4 على كل ملف في `src/app/api/` (بما فيها مسارات الموجة A إن سبقت)، تجاهل `vendorId` من body/query، مقارنة `vendor_id` → 404، منطق `applicants.decide` في `status/route.ts`، `author_*` للملاحظات من الجلسة.
  - `PayrollView.tsx` وأي `fetch` يرسل `vendorId`: حذفه.
  - `scripts/smoke-rbac.mjs`: 401/403/2xx لكل صف، رفض `subscription_status`، تجاهل `vendorId`، سقوط جلسة المعطَّل، غياب `password_hash` من كل رد. تشغيله ضد `npm run dev` مع `Origin: http://localhost:3000`.
  - _Requirements: B3_

- [x] B4. إدارة الفريق (2.7)
  - `POST /api/supervisors` (بريد+دور إجباريان، 409 للمكرّر، `initial_password` مرة واحدة)، `PATCH/DELETE /api/supervisors/[id]` بقواعد المالك/الذات، `POST /api/supervisors/[id]/password`.
  - `SupervisorsManager` في `SettingsPanels.tsx`: شارات الدور/المالك/معطَّل، تبديل التفعيل، تعديل، إعادة تعيين كلمة المرور (Alert + نسخ)، نموذج إنشاء بـ `select` دور بلا افتراضي.
  - تحقق: تعطيل مشرف ثم طلب من جلسته → 401؛ محاولة تعطيل المالك/الذات → 400.
  - _Requirements: B1, B4_

- [x] B5. إخفاء الواجهة بحسب الصلاحية — UX فقط (2.8)
  - `DashboardSidebar`/`DashboardMobileNav`: عناصر التنقل بالصلاحية، اسم المشرف وشارة الدور، تسجيل الخروج.
  - `(app)/page.tsx`, `payroll/page.tsx`, `pipeline/page.tsx`, `settings/page.tsx`: استبدال `DEMO_VENDOR_ID` بـ `session.vendor.id`، فحص الصلاحية لكل صفحة، `ForbiddenPage.tsx`، تبويبات الإعدادات المسموحة.
  - `KanbanBoard` (سحب/أهداف الإسقاط) و`ApplicantDetailDrawer` (نماذج ومستندات) بحسب `permissions`؛ `src/lib/staff/client.ts` → `handleStaffResponse` في كل `fetch`.
  - تحقق يدوي بكل دور (RTL، موبايل/سطح مكتب) ومطابقة المصفوفة 2.3.
  - _Requirements: B5_

- [x] B6. Migration وتوثيق الموجة B (2.9)
  - `supabase/migrations/0005_supervisor_roles.sql`.
  - `.kiro/steering/product.md` (الحسابات التجريبية للفريق)، `.kiro/steering/security.md` (قاعدة `requireStaff` في كل Route Handler + `withoutStaffCredentials`)، `.kiro/steering/structure.md` (`lib/staff/`, `(app)/(auth)`), `README.md`.
  - commit: `feat(rbac): supervisor login, roles and per-route permission checks`.

---

## قبل البدء

- commit للتغييرات المعلّقة الحالية (إعادة تصميم صفحة حساب البورتال + مجلد الـ spec هذا) حتى تبدأ كل موجة من شجرة نظيفة.
- قرار المالك على الأسئلة الخمسة في `design.md §6` (الافتراضات مطبَّقة إن لم يُرَد عليها).
