# Design: Vendor Landing CMS + Supervisor RBAC

> يحوّل هذا المستند `requirements.md` إلى تصميم قابل للتنفيذ. كل أسماء الملفات والدوال هنا
> فعلية أو مقترحة بصيغتها النهائية؛ `tasks.md` يقسّم العمل إلى موجتين (A = محتوى الصفحة،
> B = الهوية والصلاحيات) ويمكن تنفيذ أي منهما أولًا.

---

## 0. القرارات والانحرافات عن الـ brief (اقرأ هذا أولًا)

| # | القرار | السبب |
|---|---|---|
| D1 | **جلسة المشرف = كوكي HttpOnly موقّعة بـ HMAC** على نفس نمط `src/lib/portal/session.ts`، لا Supabase Auth | المشروع يعمل على `NEXT_PUBLIC_DATA_SOURCE=mock`؛ Supabase Auth يحتاج اتصالًا حقيقيًا وهو Task 5 في `production-guardrails`. النمط الموجود مُجرَّب ومفتاحه `APP_SECRET`. |
| D2 | **التوكن يحمل `supervisor.id` فقط** — `vendor_id` و`role` و`is_active` تُقرأ من الـ repository في كل طلب | الـ brief طلب أن تحمل الجلسة `vendor_id` و`role`. لو خُزِّنا في التوكن لاستمر مشرف مُعطَّل أو مُخفَّض الدور يعمل حتى انتهاء الكوكي. القراءة من المصدر تُطبِّق التغيير فورًا. التوقيع يغطي `password_hash` فتغيير كلمة المرور يُخرج كل الأجهزة الأخرى (نفس سلوك البورتال). |
| D3 | **مالك الشركة = صف `Supervisor` بعلم `is_owner = true` ودور `supervisor_full` ثابت** | نوع principal واحد بدل اثنين (vendor owner + supervisor) يبقي `requireStaff` بسيطًا. عمود `vendors.password_hash` الموجود في `0001_init.sql` يبقى غير مستخدم (يُحذف في migration تنظيف لاحقة). |
| D4 | **البريد الإلكتروني هو معرّف الدخول، فريد عالميًا** (`UNIQUE INDEX ON lower(email)`) | صفحة الدخول `/dashboard/login` بلا slug، فلا بد أن يحدد البريد وحده الشركة. |
| D5 | **كلمات مرور المشرفين تبدأ بكلمة مرور لمرة واحدة** يولّدها السيرفر (`generateInitialPassword`) وتُعرض مرة واحدة فقط، مع `must_change_password` | نفس تدفق إنشاء حساب البورتال في `/api/applicants/[id]/portal-account`. لا يوجد إرسال بريد في المشروع، فلا تدفق "نسيت كلمة المرور" — المالك يعيد التعيين. |
| D6 | **لا `middleware.ts` إطلاقًا** في هذه المهمة | CVE-2025-29927 على Next 14.2.5. كل حماية تُنفَّذ في Route Handlers وServer Components. إضافة middleware "للتحويل فقط" تخلق انطباعًا زائفًا بالحماية. |
| D7 | **الأدوار تُترجم إلى صلاحيات (permissions) مسمّاة** وكل مسار يطلب صلاحية، لا دورًا | مصفوفة واحدة في `src/lib/staff/permissions.ts` قابلة للاختبار؛ المسارات لا تعرف أسماء الأدوار. |
| D8 | **`landing_content` يُخزَّن `NULL` = الافتراضيات من الكود** (`src/lib/landing/defaults.ts`)، لا نسخة من النص في SQL | مصدر حقيقة واحد للنص العربي؛ أي شركة لم تعدّل محتواها ترى الصفحة الحالية بالضبط (سلوك characterization محفوظ). |
| D9 | **الأقسام المخصّصة = نص عادي فقط** (عنوان/وصف/عناصر)، تُرندر كـ React text nodes بلا `dangerouslySetInnerHTML` | لا حزم جديدة (DOMPurify مرفوض بقواعد البيئة) ولا HTML خام = لا XSS بالتصميم. |
| D10 | **`sections_order` يضم `apply` دائمًا** (يمكن تحريكه لا حذفه)، والـ Hero خارجه (ثابت أعلى الصفحة) | الـ brief: Hero وapply لا يُحذفان. وضع apply داخل الترتيب يحل سؤال "أين يقع apply لو أعدت ترتيب ما حوله". |
| D11 | **المعاينة**: رابط `/v/[slug]` يعرض **المحفوظ** فقط (مع تحذير واضح عند وجود تغييرات غير محفوظة) + **معاينة حيّة داخل المحرر** للقسم الجاري تحريره (غير المحفوظ) | معاينة كاملة لمسودة غير محفوظة في تبويب آخر تحتاج تخزين مسودات على السيرفر؛ غير مبرَّر لهذا الإصدار. |
| D12 | **`/admin` خارج النطاق** ويبقى بلا حماية كما هو (مُسجَّل كفجوة معروفة) | هوية السوبر أدمن كيان مختلف (`SuperAdmin`) وتحتاج تصميمها المستقل. |
| D13 | **الشعار يُخدَم من مسار عام `GET /api/vendors/[id]/logo`** بلا توقيع | الشعار يظهر على صفحة عامة أصلًا؛ `logo_url` يحمل `?v=<fileId>` للـ cache-busting. الصور الخاصة (مستندات) تبقى موقّعة كما هي. |

---

## 1. النطاق والموجتان

- **الموجة A (CMS)**: `landing_content` + شعار/اسم الشركة + تبويب "محتوى الصفحة" + رندر `/v/[slug]` من البيانات.
- **الموجة B (RBAC)**: دخول المشرفين، `requireStaff`، حماية كل Route Handler، إدارة الفريق بالأدوار، إخفاء عناصر الواجهة.

الموجتان مستقلتان: مسارات A الجديدة (`PATCH /api/vendors/[id]`, `/logo`) تُكتب بنداء `requireStaff(req, 'vendor.settings')` إن كانت B قد اكتملت، وإلا تُترك بلا حارس (نفس وضع بقية مسارات الداشبورد اليوم) وتُغطّى بمهمة الحراسة في B التي تعدّد كل المسارات بما فيها مسارات A.

---

## 2. الموجة B — هوية الفريق والصلاحيات

### 2.1 نموذج البيانات

`src/types/index.ts`:

```ts
export type SupervisorRole = 'accounts' | 'activations' | 'recruiter' | 'supervisor_full';

export interface Supervisor {
  id: string;
  vendor_id: string;
  name: string;
  email?: string | null;          // مطلوب عند الإنشاء من الواجهة؛ يبقى nullable في SQL للصفوف القديمة
  phone: string;
  role: SupervisorRole;
  is_active: boolean;             // false = لا يستطيع الدخول، وجلساته الحالية تتوقف فورًا
  is_owner: boolean;              // صف واحد لكل شركة؛ دوره supervisor_full ولا يُعطَّل/يُحذف/يُخفَّض
  password_hash?: string | null;  // scrypt (src/lib/security/password.ts)؛ null = لم يُفعَّل الدخول بعد
  must_change_password: boolean;
  last_login_at?: string | null;
  created_at: string;
}

/** ما يصل إلى متصفح الفريق عن زملائهم: كل شيء عدا كلمة المرور. */
export type TeamSupervisor = Omit<Supervisor, 'password_hash'>;
```

`src/lib/repository.ts` يضيف `withoutStaffCredentials(s: Supervisor): TeamSupervisor` بجوار `withoutCredentials`، ويضيف الدوال: `getSupervisorById(id)`, `getSupervisorByEmail(email)` (مقارنة `lower`), `updateSupervisor(id, patch: Partial<Pick<Supervisor,'name'|'phone'|'email'|'role'|'is_active'>>)`, `setSupervisorPassword(id, hash, mustChange)`, `recordStaffLogin(id)`. `addSupervisor` تصبح `addSupervisor(vendorId, { name, phone, email, role, password_hash })`.

**قاعدة ثابتة**: كل صفحة أو مسار يُرجع مشرفين للمتصفح يمرّ على `withoutStaffCredentials` (الصفحات التي تمرّر `supervisors` اليوم: `dashboard/page.tsx`, `dashboard/pipeline/page.tsx`, `dashboard/settings/page.tsx`؛ المسارات: `/api/supervisors*`).

### 2.2 الجلسة: التوكن والكوكي

`src/lib/security/signing.ts` — قسم جديد يطابق قسم البورتال حرفيًا مع نطاق مختلف:

```ts
export const STAFF_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;          // 7 أيام
/** `<supervisorId>.<exp>.<sig>`؛ التوقيع = HMAC('staff\0<supervisorId>.<exp>\0<passwordHash>') */
export function createStaffToken(supervisorId: string, passwordHash: string, now = Date.now()): string;
export function staffTokenSubject(token: string | null | undefined): string | null;
export function verifyStaffToken(token, supervisorId, passwordHash, now = Date.now()): boolean;
```

`src/lib/staff/session.ts` (جديد، مرآة `portal/session.ts`):

```ts
export const STAFF_COOKIE = 'ecourier_staff';   // HttpOnly, SameSite=Lax, Secure في production, path=/

export interface StaffSession {
  supervisor: Supervisor;        // الصف الكامل؛ لا يُمرَّر للمتصفح أبدًا
  vendor: Vendor;
  permissions: ReadonlySet<Permission>;
}

export async function supervisorFromCookie(value: string | undefined): Promise<Supervisor | null>;
// subject → getSupervisorById → is_active && password_hash → verifyStaffToken(value, id, password_hash)

export type StaffAuth = { ok: true; session: StaffSession } | { ok: false; response: NextResponse };

/** لمسارات الـ API. يتحقق بالترتيب: same-origin للطرق غير GET/HEAD (403) → الجلسة (401) → الصلاحية (403). */
export async function requireStaff(req: NextRequest, permission?: Permission): Promise<StaffAuth>;

/** للـ Server Components تحت /dashboard: الجلسة أو redirect إلى /dashboard/login?next=<path>. */
export async function requireStaffPage(): Promise<StaffSession>;
// إن كان must_change_password والصفحة ليست change-password → redirect('/dashboard/change-password')

export function setStaffCookie(res: NextResponse, supervisor: Supervisor): void;
export function clearStaffCookie(res: NextResponse): void;
export function hasPermission(session: StaffSession | Permission[], permission: Permission): boolean;
```

استخدام نموذجي في مسار:

```ts
const auth = await requireStaff(req, 'payroll.write');
if (!auth.ok) return auth.response;
const { vendor } = auth.session;
```

لماذا same-origin داخل `requireStaff`؟ الجلسة كوكي، فأي طلب يغيّر حالة يصبح عرضة لـ CSRF من موقع آخر؛ فحص `isSameOriginRequest` (موجود في `src/lib/http/request-guards.ts`) في مكان واحد يغطي كل المسارات المحمية.

### 2.3 مصفوفة الأدوار → الصلاحيات

`src/lib/staff/permissions.ts` — ملف نقي بلا imports (قابل للاختبار بـ `node --test` مثل `payroll/engine.ts`):

```ts
export type Permission =
  | 'dashboard.view'        // النظرة العامة + لوحة المتقدمين (قراءة)
  | 'applicants.manage'     // ملاحظات، تعيين مشرف، بيانات العمل، تحريك المراحل قبل التفعيل
  | 'applicants.documents'  // عرض مستندات الهوية وروابطها الموقّعة، الرفع نيابة عن المتقدم
  | 'applicants.decide'     // تحويل الحالة إلى activated/rejected أو منهما، إنشاء حساب البورتال
  | 'payroll.read'          // صفحات المرتبات، القسائم، ملف الدفع CSV
  | 'payroll.write'         // إدخال، نشر، تسجيل الدفع، إعادة الفتح، حذف
  | 'services.manage'       // كتالوج الخدمات (رسوم تُخصم من المرتب)
  | 'vendor.settings'       // الحاسبة، المظهر، محتوى الصفحة، المناطق، المشاريع والفروع
  | 'team.manage';          // المشرفون: إنشاء/تعديل/أدوار/تعطيل/إعادة تعيين كلمة المرور

export const ROLE_PERMISSIONS: Record<SupervisorRole, readonly Permission[]>;
export function permissionsOf(role: SupervisorRole): ReadonlySet<Permission>;
export function can(role: SupervisorRole, permission: Permission): boolean;
export const ROLE_META: Record<SupervisorRole, { label: string; description: string }>;  // عربي للواجهة
```

| Permission | accounts | activations | recruiter | supervisor_full |
|---|:-:|:-:|:-:|:-:|
| `dashboard.view` | ✓ | ✓ | ✓ | ✓ |
| `applicants.manage` | – | ✓ | ✓ | ✓ |
| `applicants.documents` | – | ✓ | ✓ | ✓ |
| `applicants.decide` | – | ✓ | – | ✓ |
| `payroll.read` | ✓ | – | – | ✓ |
| `payroll.write` | ✓ | – | – | ✓ |
| `services.manage` | ✓ | – | – | ✓ |
| `vendor.settings` | – | – | – | ✓ |
| `team.manage` | – | – | – | ✓ |

تسميات الواجهة (`ROLE_META`): `accounts` "الحسابات"، `activations` "التفعيلات"، `recruiter` "التوظيف"، `supervisor_full` "صلاحية كاملة".

ملاحظة على الـ brief: لا يوجد مسار داشبورد مستقل لتسجيل متقدم جديد (`POST /api/applicants` هو نموذج التقديم العام same-origin). لذلك لا يُستحدث مسار؛ دور `recruiter` يعمل عبر `applicants.manage` + `applicants.documents` على الطلبات الواردة.

### 2.4 جدول المسارات الكامل (كل Route Handler في `src/app/api/`)

| المسار | الطريقة | الحارس بعد B | ملاحظات |
|---|---|---|---|
| `/api/applicants` | POST | **عام** (same-origin كما هو) | نموذج التقديم العام |
| `/api/applicants/[id]/notes` | GET, POST | `applicants.manage` | `author_id`/`author_name` من الجلسة لا من الـ body |
| `/api/applicants/[id]/documents` | GET, POST | `applicants.documents` | يستبدل حارس same-origin الحالي (التتبع يستخدم `/api/track/documents` لا هذا) |
| `/api/applicants/[id]/portal-account` | POST | `applicants.decide` | |
| `/api/applicants/[id]/status` | PATCH | `applicants.manage`، و**`applicants.decide`** إذا كانت الحالة الهدف أو الحالية `activated`/`rejected` | يحمّل المتقدم أولًا (مطلوب للـ tenant check أيضًا) |
| `/api/applicants/[id]/supervisor` | PATCH | `applicants.manage` | المشرف المُعيَّن يجب أن يكون من نفس الشركة |
| `/api/applicants/[id]/work` | PATCH | `applicants.manage` | |
| `/api/branches/[id]` | PATCH | `vendor.settings` | |
| `/api/payroll/payslips` | GET / PUT | `payroll.read` / `payroll.write` | |
| `/api/payroll/payslips/[id]/status` | PATCH, DELETE | `payroll.write` | |
| `/api/payroll/weeks/[weekStart]` | GET | `payroll.read` | **يتجاهل `?vendorId`** ويستخدم `session.vendor.id`؛ يُحذف البارامتر من `PayrollView` |
| `/api/payroll/weeks/[weekStart]/payout-sheet` | GET | `payroll.read` | |
| `/api/projects` | GET / POST | `dashboard.view` / `vendor.settings` | |
| `/api/projects/[id]` | PATCH | `vendor.settings` | |
| `/api/projects/[id]/branches` | POST | `vendor.settings` | |
| `/api/services` | GET / POST | `dashboard.view` / `services.manage` | |
| `/api/services/[id]` | PATCH | `services.manage` | |
| `/api/supervisors` | POST | `team.manage` | يتجاهل `body.vendorId` |
| `/api/supervisors/[id]` | PATCH (جديد), DELETE | `team.manage` | قواعد المالك والذات في 2.7 |
| `/api/supervisors/[id]/password` | POST (جديد) | `team.manage` | إعادة تعيين → كلمة مرور لمرة واحدة |
| `/api/vendors/[id]` | PATCH | `vendor.settings` | **whitelist** (3.6) |
| `/api/vendors/[id]/logo` | POST, DELETE (جديد) | `vendor.settings` | |
| `/api/vendors/[id]/logo` | GET (جديد) | **عام** | 3.5 |
| `/api/zones` | POST | `vendor.settings` | يتجاهل `body.vendorId` |
| `/api/zones/[id]` | DELETE | `vendor.settings` | |
| `/api/staff/login` | POST (جديد) | same-origin + rate limit | 2.6 |
| `/api/staff/logout` | POST (جديد) | same-origin | يمسح الكوكي |
| `/api/staff/password` | POST (جديد) | جلسة (أي دور) | تغيير كلمة المرور الذاتي |
| `/api/track`, `/api/track/documents` | POST | **عام / توكن المتقدم** (بلا تغيير) | بوابة المتابعة |
| `/api/portal/*` | * | **جلسة البورتال** (بلا تغيير) | بوابة المندوب |
| `/api/files/[fileId]` | GET | **رابط موقّع** (بلا تغيير) | |

أخطاء موحّدة تُضاف إلى `src/lib/http/json.ts`: `unauthorized()` → `401 { error: 'سجّل الدخول أولًا' }`، `forbidden(message?)` → `403 { error: 'ليس لديك صلاحية لهذا الإجراء' }`. الشكل مسطّح `{ error }` كما بقية المشروع (غلاف الأخطاء الموحّد في production-guardrails لم يُنفَّذ بعد).

### 2.5 عزل المستأجر (tenant scoping)

الحارس يثبت *من* يطلب؛ هذه القاعدة تثبت *على ماذا*:

- أي `vendorId` في body/query **يُتجاهل**؛ المصدر الوحيد `session.vendor.id`.
- كل مسار على مورد `[id]` يحمّل المورد ويقارن `resource.vendor_id === session.vendor.id`، وإلا يرد **404** (`notFound()`) لا 403 — موارد الشركات الأخرى "غير موجودة". `PATCH /api/vendors/[id]` كذلك: `params.id !== session.vendor.id` → 404.
- الموارد الفرعية (فرع → مشروع، قسيمة → متقدم) تُقارن عبر الأب. الـ repository يضيف `getXById` حيث لا يوجد (مشاريع، فروع، خدمات، مناطق، قسائم — يُتحقَّق أثناء التنفيذ).
- `PATCH /api/applicants/[id]/supervisor`: المشرف المُعيَّن يجب أن يكون نشطًا ومن نفس الشركة (400 وإلا).

### 2.6 الدخول والخروج وكلمة المرور

**`POST /api/staff/login`** `{ email, password }` — نسخة من `/api/portal/login`:
- same-origin، `readJson`، تطبيع البريد `trim().toLowerCase()`.
- محدّدات: `createFailureLimiter('staff-account', 8, 15 min)` بمفتاح البريد، `createFailureLimiter('staff-ip', 30, 15 min)`.
- `getSupervisorByEmail` → `is_active` → `verifyPassword`؛ رسالة واحدة لكل حالات الفشل: "البريد الإلكتروني أو كلمة المرور غير صحيحة." (401). حساب معطَّل يأخذ نفس الرسالة (لا يُكشف وجوده).
- نجاح: `recordStaffLogin`، `setStaffCookie`، `200 { ok: true, must_change_password }`.

**`POST /api/staff/logout`**: same-origin → `clearStaffCookie` → `200`.

**`POST /api/staff/password`** `{ current_password, new_password }`: جلسة بأي دور → `verifyPassword(current)` → قواعد `src/lib/security/password-rules.ts` → `setSupervisorPassword(id, hashPassword(new), false)` → `setStaffCookie` بالهاش الجديد (الأجهزة الأخرى تخرج تلقائيًا).

**صفحات**: بنية `src/app/dashboard/` تنتقل إلى مجموعتي مسارات حتى لا تتطلب صفحة الدخول جلسة (الـ URLs لا تتغير):

```
src/app/dashboard/
├── (app)/                 # كل ما هو موجود اليوم يُنقل هنا كما هو
│   ├── layout.tsx         # يستدعي requireStaffPage() ويمرّر vendor + staff إلى الـ sidebar
│   ├── template.tsx, loading.tsx, page.tsx
│   ├── pipeline/  payroll/  settings/
└── (auth)/
    ├── layout.tsx         # غلاف بسيط: Wordmark + بطاقة في المنتصف، بلا sidebar
    ├── login/page.tsx     # إن وُجدت جلسة صالحة → redirect('/dashboard')
    └── change-password/page.tsx
```

- `/dashboard/login?next=/dashboard/payroll`: `next` يُقبل فقط إذا بدأ بـ `/dashboard` وليس `//` (منع open redirect).
- نموذج الدخول: بريد + كلمة مرور، رسالة الخطأ تحت النموذج، رسالة 429 نصّها من السيرفر. نص مساعد: "نسيت كلمة المرور؟ اطلب من مالك الحساب إعادة تعيينها."
- `/dashboard/change-password`: الحالية + الجديدة + التأكيد؛ القواعد تُعرض من `password-rules.ts` نفسها.

### 2.7 إدارة الفريق

**API**

- `POST /api/supervisors` `{ name, phone, email, role }` (`team.manage`): البريد مطلوب وصالح وغير مستخدم (409 `conflict`)؛ `role` مطلوب من المجموعة (400 وإلا، لا قيمة افتراضية ضمنية)؛ السيرفر يولّد `generateInitialPassword()`، يخزّن الهاش، `must_change_password = true`، ويرد `201 { supervisor: TeamSupervisor, initial_password }` — تُعرض مرة واحدة ولا تُخزَّن نصًا.
- `PATCH /api/supervisors/[id]` `{ name?, phone?, email?, role?, is_active? }` (`team.manage`) بقواعد:
  - الصف المالك (`is_owner`): لا يُعدَّل `role` ولا `is_active` من أي أحد (400).
  - الذات: لا يُعدَّل `role` ولا `is_active` للمشرف نفسه (400) — منع إقفال الحساب على نفسه.
  - الشركة يجب أن تبقى بمشرف نشط واحد على الأقل بدور `supervisor_full` (مضمون بقاعدة المالك).
- `DELETE /api/supervisors/[id]`: يبقى حذفًا فعليًا (يفصل المتقدمين كـ `ON DELETE SET NULL` كما اليوم)؛ ممنوع على المالك والذات (400).
- `POST /api/supervisors/[id]/password` (`team.manage`): كلمة مرور جديدة لمرة واحدة + `must_change_password = true`؛ الهاش الجديد يُسقط جلسات ذلك المشرف فورًا (D2).

**UI — `SupervisorsManager` في `src/components/dashboard/SettingsPanels.tsx`**

- قائمة: الاسم، البريد، شارة الدور (`ROLE_META.label`)، شارة "المالك" للصف المالك، شارة "معطَّل" عند `is_active = false`، آخر دخول.
- لكل صف (عدا المالك): تبديل تفعيل/تعطيل (confirm)، تعديل (اسم/هاتف/بريد/دور)، "إعادة تعيين كلمة المرور" (يعرض الكلمة الجديدة في `Alert` مع زر نسخ وتحذير "لن تُعرض مرة أخرى")، حذف.
- صف الذات: بلا تبديل تفعيل وبلا تغيير دور.
- نموذج الإنشاء: الاسم، الموبايل، البريد، الدور (`select` بلا قيمة مختارة مسبقًا + وصف كل دور من `ROLE_META.description`)؛ بعد النجاح نفس `Alert` بكلمة المرور الأولية.
- التبويب `team` كله يظهر فقط لمن يملك `team.manage` (الصفحة تتحقق أيضًا؛ راجع 2.8).

### 2.8 صفحات الداشبورد وإخفاء العناصر (B5 — تجربة استخدام فقط)

- `(app)/layout.tsx`: `const session = await requireStaffPage()`؛ يمرّر إلى `DashboardSidebar`/`DashboardMobileNav` الكائن `staff = { name, role, permissions: Permission[] }` (مصفوفة قابلة للتسلسل). الـ sidebar يعرض الاسم وشارة الدور وزر "تسجيل الخروج" (`POST /api/staff/logout` ثم `router.replace('/dashboard/login')`).
- عناصر التنقل: overview وpipeline (`dashboard.view`)، payroll (`payroll.read`)، settings (أي من `vendor.settings | services.manage | team.manage`).
- كل صفحة تتحقق بنفسها (لا تعتمد على الـ layout وحده): `payroll/page.tsx` → `payroll.read` وإلا تعرض `<ForbiddenPage />` (مكوّن جديد في `src/components/dashboard/ForbiddenPage.tsx`: "ليس لديك صلاحية لهذه الصفحة" + رابط النظرة العامة). `settings/page.tsx` يحسب التبويبات المسموحة: `calculator|appearance|content|zones|projects` ← `vendor.settings`، `services` ← `services.manage`، `team` ← `team.manage`؛ `?tab=` غير مسموح → أول تبويب مسموح؛ لا تبويب مسموح → `ForbiddenPage`.
- `page.tsx` (النظرة العامة): بطاقات المرتبات تظهر مع `payroll.read` فقط.
- `KanbanBoard` يستقبل `permissions`: بلا `applicants.manage` → السحب معطَّل والبطاقات للقراءة؛ بلا `applicants.decide` → عمودا "مفعّل" و"مرفوض" مُعتَّمان كأهداف إسقاط ومحاولة الإسقاط تُرجع البطاقة مع toast. `ApplicantDetailDrawer` يخفي نموذج الملاحظات/التعيين/بيانات العمل/إنشاء حساب البورتال/رفع المستندات بحسب الصلاحية، ويعرض المستندات فقط مع `applicants.documents`.
- معالجة الردود في المكوّنات العميلة: `src/lib/staff/client.ts` → `handleStaffResponse(res)`: `401` → `window.location.assign('/dashboard/login?next=' + encodeURIComponent(location.pathname))`؛ `403` → toast برسالة السيرفر. يُستخدم في كل `fetch` داخل مكوّنات الداشبورد.
- `DEMO_VENDOR_ID` يُحذف من كل صفحات الداشبورد (الـ 5 ملفات المذكورة في `src/app/dashboard/`) ويُستبدل بـ `session.vendor.id`؛ يبقى في `constants.ts` لاستخدامات الصفحة الرئيسية `/` والسوبر أدمن فقط.

### 2.9 Migration `supabase/migrations/0005_supervisor_roles.sql`

```sql
ALTER TABLE supervisors
  ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'supervisor_full',
  ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN is_owner BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN password_hash TEXT,
  ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN last_login_at TIMESTAMP;

ALTER TABLE supervisors
  ADD CONSTRAINT supervisors_role_check
    CHECK (role IN ('accounts', 'activations', 'recruiter', 'supervisor_full')),
  ADD CONSTRAINT supervisors_owner_role_check
    CHECK (NOT is_owner OR role = 'supervisor_full');

-- البريد هو معرّف الدخول: فريد عالميًا بلا حساسية لحالة الأحرف. الصفوف القديمة بلا بريد تبقى ولا تستطيع الدخول.
CREATE UNIQUE INDEX supervisors_email_unique ON supervisors (lower(email)) WHERE email IS NOT NULL;
-- مالك واحد لكل شركة.
CREATE UNIQUE INDEX supervisors_one_owner_per_vendor ON supervisors (vendor_id) WHERE is_owner;
```

`DEFAULT 'supervisor_full'` يخدم الصفوف القائمة فقط (كما في الـ brief)؛ الـ API لا يفترض دورًا افتراضيًا. `vendors.password_hash` من `0001` يبقى بلا استخدام (ملاحظة في رأس الملف؛ حذفه في migration تنظيف لاحقة).

### 2.10 بيانات الـ mock (`src/lib/mockData.ts`)

- صف مالك جديد `s-000` لـ `v-001`: `name = mockVendor.owner_name`, `email = mockVendor.email`, `role = 'supervisor_full'`, `is_owner = true`.
- s-001 → `activations`، s-002 → `recruiter`، s-003 → `accounts`، s-004 → `supervisor_full` (غير مالك). الكل `is_active = true`, `must_change_password = false`.
- كلمة المرور لكل حسابات الفريق التجريبية `demo1234` مهشّرة بـ `hashPassword` عند التحميل — نفس أسلوب `demoPortalHash` الموجود في الملف (الملف يستورد `hashPassword` بالفعل، فهو server-only).
- ثوابت `DEMO_STAFF_PASSWORD = 'demo1234'` تُصدَّر لاستخدام سكربت الـ smoke، وتُوثَّق الحسابات في `.kiro/steering/product.md` (قسم الحسابات التجريبية) والـ README.

---

## 3. الموجة A — محتوى صفحة الشركة

### 3.1 نموذج `LandingContent`

`src/types/index.ts` (يُعاد تصديره من `src/lib/landing/content.ts` حيث تعيش الثوابت):

```ts
export type LandingIcon =
  | 'wallet' | 'calendar-clock' | 'user-check' | 'radar' | 'graduation-cap' | 'map-pinned'
  | 'clipboard-check' | 'shield-check' | 'truck' | 'phone' | 'star' | 'heart-handshake' | 'clock' | 'bike';

export interface LandingFeature { icon: LandingIcon; title: string; description: string }
export interface LandingStep    { icon: LandingIcon; title: string; description: string }   // رقم الخطوة = الترتيب + 1
export interface LandingFaq     { question: string; answer: string }
export interface LandingCustomSection {
  id: string;                                   // /^[a-z0-9-]{4,32}$/ ؛ يولّده المحرر
  title: string;
  description: string;
  items: { title: string; description: string }[];
}
export type LandingSectionKey = 'calculator' | 'why' | 'how' | 'apply' | 'faq' | `custom:${string}`;

export interface LandingContent {
  version: 1;
  hero: { title: string; subtitle: string };    // title قد يحوي {company} ويُستبدل باسم الشركة عند الرندر
  why_join_us: { title: string; items: LandingFeature[] };
  how_it_works: { title: string; description: string; steps: LandingStep[] };
  faq: { title: string; items: LandingFaq[] };
  custom_sections: LandingCustomSection[];
  sections_order: LandingSectionKey[];          // الأقسام الظاهرة بترتيبها؛ 'apply' حاضر دائمًا؛ الغائب = مخفي
}
```

انحرافان صغيران عن شكل الـ brief: (1) `how_it_works[].step` لا يُخزَّن (رقم الخطوة من الترتيب فيُستحيل تكراره)، وعناصر "كيف تبدأ" تحمل `icon` كما في الصفحة الحالية؛ (2) عناوين الأقسام (`title`) قابلة للتعديل لأنها أكثر النصوص ظهورًا؛ الـ eyebrows ("لماذا نحن"، "كيف تبدأ"…) ومقدمتا الحاسبة والتقديم تبقى ثابتة في الكود.

**الحدود** (ثوابت في `content.ts`): `TITLE_MAX = 90`، `TEXT_MAX = 320`، `ANSWER_MAX = 600`؛ `why_join_us.items` 1–9؛ `steps` 2–6؛ `faq.items` 1–12؛ `custom_sections` ≤ 3 وكل منها `items` 0–8؛ `sections_order` بلا تكرار، كل مفتاح معروف (المفاتيح الثابتة أو `custom:<id>` لقسم موجود)، ويحوي `apply`.

### 3.2 الافتراضيات و`resolve`

- `src/lib/landing/defaults.ts`: `DEFAULT_LANDING_CONTENT` = النصوص الحالية **منقولة حرفيًا** من `features`/`steps`/`faqs` وفقرة الـ hero وعناوين الأقسام في `LandingSections.tsx`؛ تُحذف الثوابت من المكوّن (مصدر واحد). `sections_order` الافتراضي: `['calculator', 'why', 'how', 'apply', 'faq']` (ترتيب الصفحة اليوم).
- `hero.title` الافتراضي: `'اشتغل مندوب توصيل مع {company}'`.
- `resolveLandingContent(stored: unknown): LandingContent` — `null`/غير صالح → الافتراضيات؛ وإلا دمج **لكل مفتاح علوي** فوق الافتراضيات (`{ ...DEFAULT, ...stored, hero: { ...DEFAULT.hero, ...stored.hero } }`؛ المصفوفات تُستبدل لا تُدمج) حتى تأخذ الحقول المستقبلية افتراضياتها دون كسر JSON قديم.

### 3.3 التحقق على السيرفر

`parseLandingContent(input: unknown): { ok: true; value: LandingContent } | { ok: false; error: FieldError }` في `content.ts`:
- يرفض أي شيء ليس object؛ كل نص: `string` → `trim()` → حذف محارف التحكم عدا `\n` → ضغط الفراغات المتتالية داخل السطر → طول ≤ الحد؛ `\n` مسموح في الأوصاف والإجابات فقط وتُرندر بـ `whitespace-pre-line`.
- `icon` من قائمة `LANDING_ICONS` فقط؛ `id` بالنمط المحدد وفريد.
- `error.field` بمسار مثل `faq.items.3.answer` ليتمكن المحرر من إبراز الحقل.
- الكائن المقبول يُخزَّن كاملًا (لا تحديثات جزئية) — تبسيط يمنع حالات دمج غريبة.

### 3.4 الرندر في `/v/[slug]`

`src/app/v/[slug]/page.tsx`:

```ts
const content = resolveLandingContent(vendor.landing_content);
const visible = content.sections_order;
// Header يستقبل navLinks المشتقة من visible فقط: calculator→'#calculator' ('حاسبة الدخل'), why→'#why', how→'#how', faq→'#faq', custom→'#custom-<id>'
<LandingHeader vendor={vendor} navLinks={navLinksFor(content)} />
<LandingHero vendor={vendor} content={content.hero} zonesCount activeCouriers />
{visible.map((key) => renderSection(key))}   // switch: calculator | why | how | apply | faq | custom:<id>
<LandingFooter vendor={vendor} />
```

تغييرات `LandingSections.tsx`: `WhyJoinUs({ vendor, content })`, `HowItWorks({ content })`, `FaqSection({ content })`, `LandingHero({ ..., content })`، ومكوّن جديد `CustomSection({ section })` (نفس شكل بطاقات "لماذا نحن" بلا أيقونات، `id="custom-<id>"`). قسما الحاسبة والتقديم يُنقلان من `page.tsx` إلى مكوّنين `CalculatorSection`/`ApplySection` ليدخلا في `renderSection` بنفس الـ JSX الحالي. الأيقونات عبر خريطة ثابتة `src/components/landing/landing-icons.tsx` (`LANDING_ICON_COMPONENTS: Record<LandingIcon, LucideIcon>` بـ imports صريحة، لا استيراد ديناميكي).

### 3.5 الشعار واسم الشركة

- `Vendor` يضيف `logo_file_id?: string | null`؛ `logo_url` الموجود يصبح `/api/vendors/<id>/logo?v=<fileId>` أو `null`.
- `POST /api/vendors/[id]/logo` (multipart، حقل `file`، `vendor.settings`): `readMultipartForm(req, MAX_LOGO_BYTES)` حيث `MAX_LOGO_BYTES = 2 * 1024 * 1024` (ثابت جديد في `src/lib/uploads/limits.ts`) → `processUploadedFile(file)` (يفحص البايتات ويحذف EXIF) → رفض `application/pdf` بكود `type` → `putFile(bytes, mimeType)` → `deleteFile(oldLogoFileId)` → `updateVendor(id, { logo_file_id, logo_url })` → `200 { logo_url }`. العميل **لا** يستدعي `prepareImage` (الذي يعيد ترميز الصور) للحفاظ على شفافية PNG؛ الشعارات صغيرة.
- `DELETE /api/vendors/[id]/logo` (`vendor.settings`): `deleteFile` ثم الحقلان `null`.
- `GET /api/vendors/[id]/logo` (عام): `getVendorById` → `getFile(logo_file_id)` → بايتات بـ `Content-Type` المخزَّن، `X-Content-Type-Options: nosniff`، `Cache-Control: public, max-age=86400, immutable` (العنوان يتغير مع كل رفع بسبب `?v=`)، 404 وإلا. SVG مرفوض ضمنيًا (`sniffFileType` لا يعرفه) — مهم لأن SVG في `<img>` آمن لكن ليس إن فُتح مباشرة.
- العرض: `LandingHeader` و`LandingFooter` و`DashboardSidebar` تعرض `<img src={vendor.logo_url} alt={company_name} className="h-8 w-auto" />` عند وجود شعار، وإلا النص الحالي. يُستخدم `<img>` العادي مع تعليق `eslint-disable-next-line @next/next/no-img-element` (عنوان داخلي ديناميكي بلا loader).
- اسم الشركة يُحرَّر في نفس اللوحة (3.7) ويُحفظ عبر `PATCH /api/vendors/[id]`.

### 3.6 `PATCH /api/vendors/[id]` — whitelist

يُعاد كتابة المسار: الجسم يُقرأ بـ `readJson`، ويُقبل فقط:

| الحقل | التحقق |
|---|---|
| `company_name` | نص 3–60 حرفًا بعد `trim` وضغط الفراغات |
| `theme_color` | `/^#[0-9a-fA-F]{6}$/` |
| `calculator_settings` | الحقول الأربعة أعدادًا صحيحة ≥ 0 (نفس حدود `CalculatorSettingsPanel`) |
| `landing_content` | `parseLandingContent` |

أي مفتاح آخر (`slug`, `subscription_status`, `logo_url`, `logo_file_id`, `email`, …) → `400 { error, field }`. الرد `200` بالـ `Vendor` المحدَّث (لا يحوي أسرارًا؛ `Vendor` بلا `password_hash` في النوع).

### 3.7 واجهة التحرير

**تبويب `appearance`** (موجود): يضاف `BrandPanel` فوق `ThemeColorPanel`: معاينة الشعار الحالي، زر "رفع شعار" (`<input type="file" accept="image/png,image/jpeg,image/webp">` + `postFormWithProgress`)، "إزالة"، وحقل اسم الشركة بنمط saved/dirty نفسه.

**تبويب جديد `content`** ("محتوى الصفحة") → `LandingContentEditor` في ملف جديد `src/components/dashboard/LandingContentEditor.tsx`:
- الحالة: `saved: LandingContent` (من السيرفر) و`draft: LandingContent`؛ `dirty = !deepEqual(draft, saved)`.
- العمود الأيمن (RTL = البداية): قائمة الأقسام قابلة للترتيب بـ `@dnd-kit/sortable` (`SortableContext` + `verticalListSortingStrategy` + `useSortable`؛ `KeyboardSensor` مع `sortableKeyboardCoordinates` للوصولية)، لكل صف: مقبض سحب، اسم القسم، مفتاح إظهار/إخفاء (معطَّل لـ `apply`)، وللأقسام المخصّصة زر حذف. أعلى القائمة: Hero (ثابت، غير قابل للسحب) وزر "إضافة قسم" (معطَّل عند 3 أقسام مخصّصة).
- العمود الأيسر: نموذج القسم المختار — Hero (عنوان مع تلميح `{company}`، فقرة)؛ "لماذا نحن" (عنوان + عناصر: أيقونة من `LANDING_ICON_COMPONENTS`، عنوان، وصف؛ إضافة/حذف/ترتيب بأزرار ↑↓)؛ "كيف تبدأ" (عنوان، وصف، خطوات بنفس الأسلوب)؛ "الأسئلة الشائعة" (سؤال/جواب)؛ قسم مخصّص (عنوان، وصف، عناصر). عدّادات الأحرف تظهر عند 80% من الحد. أخطاء السيرفر تُعرض بجوار الحقل عبر `error.field`.
- أسفل النموذج: **معاينة حيّة** للقسم المختار من المسودة، تُرندر بالمكوّنات نفسها (`WhyJoinUs`/`HowItWorks`/`FaqSection`/`CustomSection`/`LandingHero` في وضع مصغّر) داخل `<div style={vendorThemeStyle(vendor.theme_color)}>` وبعنوان "معاينة غير محفوظة".
- شريط الإجراءات (ثابت أسفل اللوحة): "حفظ" (معطَّل إن لم يكن dirty) → `PATCH /api/vendors/[id] { landing_content: draft }`؛ "تراجع" → `draft = saved`؛ "معاينة الصفحة" → `/v/<slug>` في تبويب جديد، وعند `dirty` يظهر بجواره تحذير `Alert` دائم: "المعاينة تعرض آخر نسخة محفوظة — لديك تغييرات غير محفوظة". "إعادة النص الافتراضي" يضبط `draft = DEFAULT_LANDING_CONTENT` (بعد confirm).
- `settings/page.tsx` يضيف `content` إلى `SettingsTab` والتحقق من `?tab=`؛ `SettingsView` يضيف التبويب.

### 3.8 Migration `supabase/migrations/0004_vendor_content.sql`

```sql
-- NULL = الافتراضيات من الكود (src/lib/landing/defaults.ts)؛ لا نسخة من النص هنا عمدًا (مصدر واحد).
ALTER TABLE vendors
  ADD COLUMN landing_content JSONB
    CHECK (landing_content IS NULL OR jsonb_typeof(landing_content) = 'object'),
  ADD COLUMN logo_file_id TEXT;   -- معرّف الملف خلف logo_url (ذاكرة الآن، Supabase Storage لاحقًا)
```

### 3.9 Known_Weak_Behavior (مُعلَن لا مقرَّر)

- لا HTML ولا تنسيق (عريض/روابط) في أي نص؛ `\n` فقط. من يحتاج روابطًا في الأقسام المخصّصة سيضطر لكتابتها نصًا. الرفع إلى محرر منسّق لاحقًا يستلزم sanitizer (حزمة جديدة = تأكيد مسبق) وهو خارج هذا الإصدار.
- `landing_content` يُحفظ كاملًا في كل مرة؛ تعديلان متزامنان من مشرفَين يتغلب آخرهما (لا versioning). مقبول لحجم فريق الشركة الواحدة.
- المعاينة في تبويب جديد تعرض المحفوظ فقط (D11).

---

## 4. خريطة الملفات

**جديد**

| الملف | المحتوى |
|---|---|
| `src/lib/staff/permissions.ts` | `Permission`, `ROLE_PERMISSIONS`, `permissionsOf`, `can`, `ROLE_META` (نقي بلا imports) |
| `src/lib/staff/session.ts` | `STAFF_COOKIE`, `StaffSession`, `requireStaff`, `requireStaffPage`, `set/clearStaffCookie`, `hasPermission` |
| `src/lib/staff/client.ts` | `handleStaffResponse` للمكوّنات العميلة |
| `src/lib/staff/__tests__/permissions.test.ts` | المصفوفة بالكامل + `can` لكل دور |
| `src/lib/landing/content.ts` | الأنواع، الحدود، `LANDING_ICONS`, `parseLandingContent`, `resolveLandingContent`, `navLinksFor` |
| `src/lib/landing/defaults.ts` | `DEFAULT_LANDING_CONTENT` |
| `src/lib/landing/__tests__/content.test.ts` | قبول الافتراضيات، رفض الحدود/الأيقونات/`apply` الغائب/HTML كنص عادي |
| `src/components/landing/landing-icons.tsx` | `LANDING_ICON_COMPONENTS` |
| `src/components/dashboard/LandingContentEditor.tsx` | المحرر (3.7) |
| `src/components/dashboard/BrandPanel.tsx` | الشعار + اسم الشركة |
| `src/components/dashboard/ForbiddenPage.tsx` | صفحة 403 |
| `src/app/dashboard/(auth)/{layout,login/page,change-password/page}.tsx` | صفحات الدخول |
| `src/app/api/staff/{login,logout,password}/route.ts` | 2.6 |
| `src/app/api/supervisors/[id]/password/route.ts` | إعادة تعيين |
| `src/app/api/vendors/[id]/logo/route.ts` | GET/POST/DELETE |
| `supabase/migrations/0004_vendor_content.sql`, `0005_supervisor_roles.sql` | |

**مُعدَّل**: `src/types/index.ts`، `src/lib/repository.ts`، `src/lib/mockData.ts`، `src/lib/security/signing.ts`، `src/lib/http/json.ts`، `src/lib/uploads/limits.ts`، كل مسارات `src/app/api/` في جدول 2.4، `src/app/dashboard/*` (نقل إلى `(app)/` + إزالة `DEMO_VENDOR_ID`)، `src/components/dashboard/{DashboardSidebar,SettingsPanels,KanbanBoard,ApplicantDetailDrawer}.tsx`، `src/components/payroll/PayrollView.tsx` (حذف `vendorId` من الطلبات)، `src/components/landing/LandingSections.tsx`، `src/app/v/[slug]/page.tsx`، `package.json` (`test:payroll` يضيف globs الاختبارات الجديدة)، `README.md` و`.kiro/steering/product.md` (الحسابات التجريبية) و`.kiro/steering/structure.md` (المجلدات الجديدة).

---

## 5. الاختبار والتحقق

1. **وحدات (`node --test`)**: `permissions.test.ts` (كل خلية في المصفوفة)، `content.test.ts` (الافتراضيات تمرّ، كل حد يُرفض برسالة وحقل، `apply` إجباري، `<script>` يُقبل كنص ويبقى نصًا)، إضافة اختبارات `createStaffToken/verifyStaffToken` إلى اختبارات `signing` الموجودة (توكن البورتال لا يُقبل كتوكن فريق والعكس — النطاق مختلف).
2. **tsc + lint + build**: `npx tsc --noEmit` و`npm run lint` بلا أخطاء؛ build معزول كما جرى سابقًا.
3. **Smoke RBAC** (سكربت `scripts/smoke-rbac.mjs` ضد `npm run dev` على :3000، بترويسة `Origin: http://localhost:3000`): يسجّل الدخول بالحسابات الخمسة ويتحقق أن كل صف في جدول 2.4 يرد **401** بلا كوكي، **403** لدور بلا الصلاحية، **2xx/404** لدور بالصلاحية؛ وأن `PATCH /api/vendors/[id]` يرفض `subscription_status`؛ وأن `?vendorId` لشركة أخرى يُتجاهل؛ وأن تعطيل مشرف يُسقط جلسته في الطلب التالي؛ وأن `/api/supervisors` لا يُرجع `password_hash` أبدًا.
4. **يدوي (RTL، موبايل وسطح مكتب)**: الدخول بكل دور ومطابقة عناصر الـ sidebar/التبويبات/أعمدة الـ Kanban مع المصفوفة؛ تحرير كل قسم ومعاينته حيًّا ثم حفظه ورؤيته على `/v/fast-delivery`؛ إخفاء قسم وتأكيد اختفاء رابطه من الهيدر؛ رفع شعار PNG شفاف وإزالته؛ شركة بلا `landing_content` تعرض الصفحة الحالية بلا فرق بصري (مقارنة لقطتَي شاشة قبل/بعد).

---

## 6. خارج النطاق وأسئلة مفتوحة

**خارج النطاق** (يُسجَّل لمهام لاحقة): هوية `/admin`؛ سجل تدقيق لتغييرات الأدوار؛ إيقاف الدخول عند `subscription_status = suspended` (سطر واحد في `requireStaff` حين يُقرَّر)؛ حذف `vendors.password_hash`؛ محرر منسّق للأقسام.

**أسئلة تحتاج قرار المالك قبل التنفيذ** (الافتراض المطبَّق بين قوسين):
1. مدة جلسة الفريق 7 أيام؟ (نعم)
2. المالك كصف `Supervisor` بعلم `is_owner` بدل حساب مستقل للشركة؟ (نعم — D3)
3. كلمة مرور لمرة واحدة يعرضها المالك للمشرف بدل إرسال بريد؟ (نعم — لا يوجد بريد في المشروع)
4. دور `accounts` لا يرى لوحة المتقدمين التفصيلية ولا المستندات، لكنه يرى النظرة العامة؟ (نعم)
5. الحد الأقصى 3 أقسام مخصّصة و12 سؤالًا شائعًا؟ (نعم)
