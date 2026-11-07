# Task للـ Kiro: إدارة محتوى صفحة الشركة العامة + صلاحيات مخصصة للمشرفين (RBAC)

> هذا Task موسّع بصيغة متوافقة مع منهجية Kiro (Spec-driven). الصق هذا الملف كامل في محادثة جديدة مع Kiro، أو احفظه كـ `.kiro/specs/vendor-cms-and-rbac/requirements.md` واطلب منه "نفّذ الـ requirements دي، ابدأ بـ design.md".

## السياق (لماذا هذا Task ضروري)

راجعت الكود الحالي ولقيت فجوتين حقيقيتين:

1. **صفحة الشركة العامة (**`/v/[slug]`**)**: الشعار، اسم الشركة، ونص كل قسم (الهيرو، "ليه تنضم لنا"، "إزاي تبدأ"، "الأسئلة الشائعة") **مكتوبة ثابتة** في `src/components/landing/LandingSections.tsx` — الوحيد القابل للتعديل من لوحة `/dashboard/settings` حاليًا هو **لون الهوية فقط** (`ThemeColorPanel`). لا توجد واجهة لتعديل الشعار أو الاسم أو محتوى أي قسم أو إضافة/حذف قسم.
2. **نظام المشرفين (**`Supervisor`**)**: النوع الحالي في `src/types/index.ts` هو:```ts export interface Supervisor { id: string; vendor_id: string; name: string; email?: string | null; phone: string; created_at: string; }

```**لا

---

## الميزة أ: إدارة محتوى صفحة الشركة العامة (Vendor Landing CMS)

### Requirement A1: تعديل الشعار واسم الشركة من لوحة التحكم

**WHEN** يفتح صاحب الحساب (vendor) تبويب "المظهر" (`appearance`) في `/dashboard/settings` **THEN** يجب أن يرى حقلين لتعديل: (1) الشعار (رفع صورة جديدة أو حذف الحالي، يُخزَّن عبر `src/lib/storage.ts` مثل مستندات المتقدمين) و(2) اسم الشركة المعروض (`company_name`). **AND WHEN** يحفظ، **THEN** يتحدّث الشعار والاسم فورًا على `/v/[slug]` بدون إعادة نشر.

ملف `Vendor` (`src/types/index.ts`) يحتوي أصلًا على `logo_url` و`company_name` — التعديل المطلوب هو واجهة الإدارة فقط + مسار رفع ملف الشعار، لا تغيير في الـ schema.

### Requirement A2: تحويل محتوى الأقسام من ثابت إلى بيانات قابلة للتعديل

**WHEN** يتم تحميل `/v/[slug]` **THEN** يجب أن تُقرأ نصوص الأقسام التالية من بيانات الـ vendor بدلًا من كونها ثابتة في `LandingSections.tsx`:

- قسم الهيرو (العنوان الفرعي، الوصف)
- قسم "ليه تنضم لنا" (`WhyJoinUs`) — قائمة بنود قابلة للتعديل
- قسم "إزاي تبدأ" (`HowItWorks`) — خطوات قابلة للتعديل (نص كل خطوة)
- قسم "الأسئلة الشائعة" (`FaqSection`) — أسئلة وأجوبة قابلة للإضافة/التعديل/الحذف

**Design note لـ Kiro**: أضف جدول/حقل JSONB جديد في migration (`supabase/migrations/0004_vendor_content.sql`) باسم مقترح `landing_content` على جدول `vendors`، بالشكل:

```json
{
  "hero": { "subtitle": "...", "description": "..." },
  "why_join_us": [{ "icon": "...", "title": "...", "description": "..." }],
  "how_it_works": [{ "step": 1, "title": "...", "description": "..." }],
  "faq": [{ "question": "...", "answer": "..." }]
}

```

القيم الافتراضية = النص الحالي الثابت بالضبط (حتى لا ينكسر أي vendor موجود عند الترحيل — هذا سلوك "characterization" يجب الحفاظ عليه، راجع `.kiro/specs/production-guardrails/requirements.md` إن وُجد تعارض).

### Requirement A3: إضافة وحذف قسم كامل

**WHEN** يطلب صاحب الحساب إضافة قسم جديد (مثال: "آراء المناديب" / Testimonials) أو حذف قسم موجود (باستثناء الهيرو وقسم التقديم `#apply` اللذين لا يُحذفان) **THEN** يجب أن يتوفر في `landing_content` مصفوفة `sections_order: string[]` تحدد ترتيب وظهور الأقسام القابلة للتبديل، وواجهة في `/dashboard/settings` (تبويب جديد "محتوى الصفحة" أو توسعة تبويب "appearance") لإعادة الترتيب (drag & drop، بنفس مكتبة `@dnd-kit` المستخدمة في Kanban) والتفعيل/التعطيل.

**Known_Weak_Behavior (وضعه صريحًا كتحذير، لا كقرار نهائي)**: السماح بـ"قسم حر النص" (custom HTML/rich text) يفتح خطر XSS إذا لم يُعقَّم الإدخال. يجب أن يستخدم أي محرر نص غني مكتبة تعقيم (مثل `DOMPurify`) قبل الحفظ، أو أن يُقيَّد القسم المخصص بحقول نصية عادية (title/description) بدون HTML خام.

### Requirement A4: المعاينة قبل النشر

**WHEN** يعدّل صاحب الحساب أي محتوى **THEN** يجب أن يتوفر رابط "معاينة" (الموجود جزئيًا بالفعل: `/v/${vendor.slug}` target="_blank") يعرض التغييرات الحالية قبل التأكيد، مع تمييز واضح بين "محفوظ" و"معاينة غير محفوظة" (نفس نمط `dirty` المستخدم في `CalculatorSettingsPanel` و`ThemeColorPanel` الموجودين فعليًا).

---

## الميزة ب: صلاحيات مخصصة لحسابات المشرفين (Role-Based Access Control)

### Requirement B1: إضافة حقل الدور (role) لنموذج المشرف

**WHEN** يتم إنشاء أو تعديل مشرف **THEN** يجب أن يحمل كل `Supervisor` حقل `role` من مجموعة أدوار محددة مسبقًا على الأقل:

- `accounts` — مسؤول الحسابات (الرواتب، كشوف الدفع، البيانات المالية)
- `activations` — مسؤول التفعيلات (مراجعة المستندات، تفعيل/رفض المتقدمين)
- `recruiter` — مسؤول تسجيل مناديب جدد (إنشاء طلبات تقديم، إدارة الـ pipeline المبدئي)
- `supervisor_full` — صلاحية كاملة (الوضع الافتراضي لصاحب الحساب نفسه، أو لمشرف موثوق بالكامل)

**Design note**: امتداد migration جديد `supabase/migrations/0005_supervisor_roles.sql`:

```sql
ALTER TABLE supervisors
  ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'supervisor_full';
-- قيد CHECK يفرض القيم المسموحة فقط
ALTER TABLE supervisors
  ADD CONSTRAINT supervisors_role_check
  CHECK (role IN ('accounts', 'activations', 'recruiter', 'supervisor_full'));

```

وتحديث `src/types/index.ts`:

```ts
export type SupervisorRole = 'accounts' | 'activations' | 'recruiter' | 'supervisor_full';
export interface Supervisor {
  // ... الحقول الحالية
  role: SupervisorRole;
}

```

### Requirement B2: تسجيل دخول فعلي للمشرف (هذا غير موجود حاليًا — توضيح مهم)

**ملاحظة حرجة لـ Kiro قبل التنفيذ**: لا يوجد حاليًا أي نظام مصادقة (authentication) لحسابات المشرفين أو صاحب الحساب على `/dashboard` أو `/admin` — هذا مذكور صريحًا في "Out of scope" بملف `.kiro/specs/production-guardrails/requirements.md` ("Authentication for staff, dashboard, and admin API routes... Task 5"). **لذلك هذا الـ Requirement يعتمد على أن تكون خطة ربط Supabase Auth (أو نظام جلسة مماثل لبوابة المندوب الحالية في **`src/lib/portal/session.ts`**) قد نُفِّذت أولًا أو كجزء من هذا Task.**

**WHEN** يحاول مشرف تسجيل الدخول بحساب خاص به (بريد + كلمة مرور، على نمط `src/lib/security/password.ts` المستخدم في بوابة المندوب) **THEN** يُنشأ له جلسة موقّعة (بنفس آلية `src/lib/portal/session.ts` و`src/lib/security/signing.ts`) تحمل `vendor_id` و`role` الخاصين به.

### Requirement B3: فرض الصلاحية على كل Route Handler (لا على الواجهة فقط)

**ملاحظة أمان حرجة (راجع **`.kiro/steering/security.md`** و**`.kiro/steering/tech.md`**)**: Next.js 14.2.5 لا يُصلح [CVE-2025-29927](https://github.com/advisories/GHSA-f82v-jwr5-mffw) الذي يسمح بتجاوز الـ middleware بالكامل من جانب العميل. **لذلك لا يجوز الاعتماد على الـ middleware وحده لفرض الصلاحيات.**

**WHEN** يصل طلب لأي من مسارات الـ API التالية (قائمة غير نهائية، يجب حصرها بالكامل أثناء التصميم):

- `/api/payroll/*`, `/api/payroll/weeks/*/payout-sheet` → **صلاحية **`accounts`** أو **`supervisor_full`** فقط**
- `/api/applicants/[id]` (تغيير `status` إلى `activated`/`rejected`) → **صلاحية **`activations`** أو **`supervisor_full`** فقط**
- `POST /api/applicants` (تسجيل متقدم جديد من لوحة الداشبورد، إن وُجد مسار مماثل غير مسار التقديم العام) → **صلاحية **`recruiter`** أو **`supervisor_full`** فقط**
- `/api/supervisors/*` (إدارة حسابات المشرفين أنفسهم) → **صلاحية **`supervisor_full`** فقط** (لا يجوز لمشرف عادي إنشاء مشرفين آخرين)

**THEN** يجب أن يتحقق كل Route Handler بنفسه من دور المستخدم المُستخرَج من الجلسة الموقّعة (لا من أي قيمة يرسلها العميل في body/query)، ويرجع `403 Forbidden` (بصيغة error envelope الموحّدة إن كانت منفذة من Task الـ production-guardrails، وإلا `{ error: "..." }` بسيطة) عند غياب الصلاحية.

### Requirement B4: واجهة إدارة المشرفين وصلاحياتهم

**WHEN** يفتح صاحب الحساب (دور `supervisor_full` فقط) تبويب "المشرفين" (`team`) في `/dashboard/settings` **THEN** يجب أن تضاف قائمة اختيار دور (role) عند إنشاء مشرف جديد أو تعديل موجود، في `SupervisorsManager` (المكوّن الموجود فعليًا في `src/components/dashboard/SettingsPanels.tsx`)، بالإضافة لحقل تفعيل/تعطيل الحساب (`is_active`) دون حذفه نهائيًا (soft-disable).

### Requirement B5: إخفاء عناصر الواجهة غير المصرَّح بها (تحسين تجربة، لا بديل عن B3)

**WHEN** يسجّل مشرف دخوله بدور محدد (مثل `activations`) **THEN** يجب أن تُخفى من الواجهة الروابط/الأزرار الخاصة بوظائف لا يملك صلاحيتها (مثل تبويب المرتبات لو دوره `recruiter` فقط) — **هذا تحسين لتجربة المستخدم فقط ولا يُعتبر طبقة أمان**؛ الأمان الحقيقي دائمًا من Requirement B3 على مستوى الـ Route Handler.

---

## قيود إلزامية على التنفيذ (من `.kiro/steering/`)

1. **لا floating point في أي مبلغ مالي** — أي حساب مرتبط بصلاحية `accounts` يتعامل مع أرقام integer بالقرش فقط (`src/lib/money.ts`).
2. **لا تُرجع بيانات حساسة (**`password_hash`**, **`national_id`**, **`documents`**) لأي استجابة API** بصرف النظر عن دور المستدعي، إلا لمن يملك صلاحية فعلية ومُحدَّدة لذلك البيانات بعينها.
3. **كل أسرار الجلسة (مفاتيح التوقيع) من **`APP_SECRET`** عبر env vars فقط** — لا قيم مكتوبة في الكود.
4. **لا تفترض وجود اتصال Supabase فعلي** — نفّذ التغييرات بما يتوافق مع طبقة `src/lib/repository.ts` الحالية (mock) أولًا، مع كتابة الـ migrations SQL جاهزة للتفعيل اللاحق.

## خارج النطاق (Out of scope لهذا Task تحديدًا)

- تسجيل تدقيق كامل (audit trail) لكل تغييرات الصلاحيات — Task مستقل محتمل لاحقًا.
- أدوار مخصصة بالكامل (custom roles builder) — الأدوار الأربعة المذكورة ثابتة في هذا الإصدار.
- محرر WYSIWYG كامل لمحتوى الأقسام — حقول نصية بسيطة (title/description/items) تكفي في هذا الإصدار.

## خطوات مقترحة لـ Kiro (Workflow)

1. اكتب `design.md` يغطي: مخطط الجلسة الجديدة للمشرفين، مخطط البيانات (`landing_content` JSONB + `supervisors.role`)، وقائمة كاملة لكل Route Handler يحتاج فرض صلاحية.
2. اكتب `tasks.md` مقسّمة لموجتين منطقيتين: (أ) CMS لمحتوى الصفحة العامة — مستقلة تمامًا، (ب) RBAC للمشرفين — تعتمد على وجود مصادقة فعلية أولًا.
3. ابدأ بالموجة (أ) إن كنت تريد نتيجة مرئية سريعة، أو بالموجة (ب) إن كانت الأولوية الأمنية (التحكم في من يرى الرواتب) أهم الآن.

