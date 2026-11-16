# eCourier

منصة SaaS متكاملة لشركات التوصيل (DSPs) لإدارة توظيف وتفعيل مناديب التوصيل — صفحات تقديم مخصصة،
لوحة CRM بنظام Kanban، بوابة سوبر أدمن، وبوابة تتبع للمتقدمين.

الهوية: **eCourier Brand Guidelines v2.5**، والمكونات والـ tokens من **Sekka Design System v1.0**.
واجهة عربية RTL بالكامل.

---

## 📦 التشغيل محليًا

```bash
npm install
npm run dev
```

ثم افتح: `http://localhost:3000`

| الصفحة | الوصف |
|---|---|
| `/` | The platform website: home, features, pricing, customers, about, FAQ, contact, terms, privacy (edited from `/admin/website`; see below) |
| `/admin` | Platform console for the SaaS owners (sign-in required; see "Platform console" below) |
| `/dashboard` | لوحة تحكم الشركة — نظرة عامة |
| `/dashboard/pipeline` | لوحة Kanban لإدارة المتقدمين (Drag & Drop) |
| `/dashboard/payroll` | المرتبات الأسبوعية: إدخال أسبوع كل مندوب، النشر، تسجيل الدفع، وكشف الدفع CSV |
| `/dashboard/settings` | Calculator, tenant identity/logo, editable application-page content and order, zones, team, projects/branches, optional services |
| `/v/fast-delivery` | صفحة التقديم العامة: حاسبة الدخل ونموذج من 4 خطوات يقرأ الرقم القومي ويرفع المستندات |
| `/v/fast-delivery/track` | بوابة المتابعة للمتقدم: المرحلة، المشرف، ورفع المستندات الناقصة |
| `/v/fast-delivery/portal` | بورتال المندوب (PWA): التقفيلات الأسبوعية، الخدمات، طريقة القبض، المستندات |

بيانات تجريبية جاهزة تلقائيًا: شركة "شركة التوصيل السريع" مع 18 متقدم موزعين على كل الحالات،
فريق من 5 أعضاء، 4 مناطق خدمة، مشروع "Amazon Now" بفرعين، وتقفيلتان لكل مندوب مفعّل.
كلمة مرور أي متقدم تجريبي في بوابة المتابعة: `1234`.
حساب البورتال التجريبي: اسم المستخدم `amz1014` وكلمة المرور `demo1234` (المندوب وائل محمود).

### دخول فريق الشركة (`/dashboard/login`)

لوحة الشركة تتطلب تسجيل الدخول. كلمة المرور لكل الحسابات التجريبية `demo1234`، وصفحة الدخول
تعرضها (في وضع `mock` فقط) لتختار منها بنقرة:

| البريد | الدور | ما يراه |
|---|---|---|
| `owner@fastdelivery.eg` | المالك — صلاحية كاملة | كل شيء، وإدارة الفريق |
| `hoda@fastdelivery.eg` | صلاحية كاملة | كل شيء، وإدارة الفريق |
| `mahmoud@fastdelivery.eg` | التفعيلات | المتقدمون ومستنداتهم، التفعيل والرفض، حساب البورتال |
| `sara@fastdelivery.eg` | التوظيف | المتقدمون ومستنداتهم حتى مرحلة التدريب؛ بلا تفعيل أو رفض |
| `omar@fastdelivery.eg` | الحسابات | المرتبات وكشف الدفع والخدمات؛ بلا بيانات المتقدمين |

الأدوار تُترجم إلى صلاحيات مسمّاة في `src/lib/staff/permissions.ts`، وكل Route Handler تحت
`/api` يتحقق منها بنفسه عبر `requireStaff()` (`src/lib/staff/session.ts`) — لا اعتماد على
middleware. إخفاء عناصر الواجهة بحسب الدور تحسين تجربة فقط؛ الحماية الفعلية في المسارات.

```bash
npm test                      # كل اختبارات src/**/__tests__ (node --test، بدون حزم إضافية)
node scripts/smoke-rbac.mjs   # اختبار دخاني للصلاحيات ضد npm run dev على :3000 (401/403/عزل الشركات/غياب كلمات المرور من الردود)
```

### Tenant website and platform enforcement

Each tenant controls its `/v/[slug]` application website from `/dashboard/settings`:

- **Appearance:** company name, byte-sniffed JPEG/PNG/WebP logo and theme color. Saved values appear
  immediately on the application page, tracking portal, courier portal and dashboard navigation.
- **Page content:** hero text, feature cards, steps, FAQ, up to three custom plain-text sections,
  section visibility and ordering. The application form cannot be hidden. No raw HTML is accepted.
- **Live calculator:** the public income calculator reads the tenant's saved calculator values.

Platform subscription state is enforced at every server boundary. Expired or suspended tenants
cannot sign in, use an existing dashboard/portal session, submit/track applications, or expose the
public tenant page. Plan features and limits are checked in Route Handlers, not only hidden in the
UI: payroll/export, courier portal, optional services, custom branding, active couriers, staff,
zones and active projects. Limit checks plus writes share one optimistic transaction so concurrent
requests cannot exceed a limit. Platform support sessions remain read-only and can inspect a
suspended tenant.

### Platform console (`/admin`)

`/admin` is the console for the people who run the SaaS; `/dashboard` is a delivery company's own
panel. The two never share a session.

1. Put the first operator in `.env` (quote the password if it contains `#` or `$`, or `.env` cuts
   it short):

   ```bash
   PLATFORM_BOOTSTRAP_EMAIL=you@example.com
   PLATFORM_BOOTSTRAP_PASSWORD="a-long-password-2026"
   ```

2. Restart `npm run dev` and sign in at `http://localhost:3000/admin/login`. There are no seeded
   operators and no credentials in code; add more from `/admin/settings` (each gets a one-time
   password and changes it at first sign-in).

| Screen | What it does |
|---|---|
| `/admin` | Overview: active tenants, MRR, trials, couriers; tenants by status; what needs attention today; recent activity |
| `/admin/tenants` | Search, filter by status and plan, sort, bulk extend-trial / suspend / reactivate |
| `/admin/tenants/new` | Onboarding wizard: profile, plan, branding, entitlements, review; creates the owner with a one-time password |
| `/admin/tenants/[id]` | One page: profile, plan and billing, usage, staff (reset password, deactivate), content, audit log; "view as tenant" |
| `/admin/tenants/[id]/entitlements` | Per-tenant overrides: inherited, enabled or disabled, with the resolved value and why |
| `/admin/plans` · `/admin/coupons` | Plans with monthly and annual prices and their entitlements; discount coupons with live usage |
| `/admin/billing` | Manual payments across tenants, renewals and trials ending soon (no payment gateway yet) |
| `/admin/staff` · `/admin/activity` | Every tenant's staff in one table; the full append-only audit log |

Roles: `super_admin` does everything; `support` reads everything and can open a 30-minute read-only
support session on a tenant's real `/dashboard`. Every `/api/admin` route checks the permission
itself (`requireAdmin` in `src/lib/platform/session.ts`), and every write is audited with its reason.

```bash
node scripts/smoke-admin.mjs  # Console smoke test against npm run dev on :3000; reads the bootstrap pair from .env
```

### Platform website and its editor (`/` and `/admin/website`)

The public website at `/` and `/<page>` is rendered from published content; none of its text is in
code. Operators edit it at `/admin/website`:

- **Pages:** the home page, built-in pages (they can be hidden; their address is fixed) and custom
  pages (create, rename, change the address, delete). Reorder them with the arrows and choose which
  ones appear in the menu.
- **Sections:** 14 types (hero, page header, client logos, features, steps, product showcase,
  numbers, pricing, testimonials, FAQ, call to action, contact form, long text, image and text). Add
  them from the library; edit every text, button and link; hide, move, duplicate or delete them. List
  items (logos, cards, questions…) are added, reordered and removed the same way.
- **Images:** JPEG, PNG or WebP up to 5 MB (no SVG): client logos, the site logo, section images.
- **Settings:** brand, header buttons, announcement bar, footer columns, contact details, social
  links, default SEO.
- **Draft, preview, publish:** every edit lands in a draft. The preview shows it inside the editor
  at desktop, tablet and phone widths, or in its own tab. Publishing makes it live and keeps the last
  20 versions; restoring copies a version into the draft, and discard drops unpublished edits.
- **Requests:** the contact form's submissions arrive at `/admin/website/leads` (new, contacted,
  closed). New requests also appear as a direct alert on `/admin` and a live sidebar badge that
  refreshes every 30 seconds without returning lead details. Same-origin only, 5 per IP per hour,
  with a honeypot field. No e-mail notification yet.

Prices come from the live plans in `/admin/plans`, and the hero numbers are counted from the
platform; only their labels are content. `super_admin` edits and publishes (`site.manage`);
`support` reads everything. Publish, discard, restore and request status changes are audited.

In local mock mode the content, requests and images live in `.data/site/` (`content.json`,
`leads.json`, `media/`). With `NEXT_PUBLIC_DATA_SOURCE=supabase`, the editor uses
`site_documents`, `site_versions`, `site_leads` and the public `site-media` bucket. Published
content, catalogue plans and live numbers bypass Next's persistent cache, so a saved price or
publish is visible on the following request. Set `NEXT_PUBLIC_SITE_URL` to the public address so
sitemap, canonical and share links use it.

The seed content (testimonials, numbers, contact details, terms and privacy) is sample text to
replace before going live.

```bash
node scripts/smoke-site.mjs   # Website and editor smoke test against npm run dev on :3000; republishes the starting content at the end
```

### Deployment and database changes

The private GitHub repository is `aohijazi/eCourier`. Because the Vercel GitHub App cannot access
this private repository from the new Vercel team, `.github/workflows/deploy.yml` performs the same
flow through the Vercel CLI: every push first runs TypeScript, ESLint and the unit tests; `main`
builds a production deployment, verifies its root URL, then promotes it to the production domain;
other branches create verified preview deployments. Failed checks are never promoted. Before any
push:

```bash
npm run verify                # TypeScript, ESLint, unit tests; do not push if this fails
```

Database migrations are intentionally separate from a Git push. This checkout is linked to the
Supabase project `rxfsihfddvjyzzmbjupg`; the wrapper refuses to run if the local link points anywhere
else. Before pushing code that depends on a new file under `supabase/migrations/`:

```bash
npm run db:push:dry           # Show pending migrations without changing the database
npm run db:push               # Apply them to the linked eCourier database
```

The local Supabase link lives under the ignored `supabase/.temp/`. On a new checkout, authenticate
with the eCourier Supabase account and run:

```bash
supabase link --project-ref rxfsihfddvjyzzmbjupg
```

Never commit `.env*`, `.vercel/`, Supabase CLI state, database dumps or backup exports. The
service-role key is named `SUPABASE_SERVICE_ROLE_KEY` and is server-only; it must never use a
`NEXT_PUBLIC_` prefix.

The Supabase Free plan has no backups. Export every application table and every object in both
Storage buckets before a migration or periodically while the trial runs:

```bash
npm run db:backup             # writes a timestamped, sensitive, git-ignored folder under backups/
```

`GET https://ecourier.vercel.app/api/health` performs a real database query without returning any
row or configuration. `.github/workflows/keepalive.yml` calls it every three days so the Free
project remains active; the endpoint is also suitable for an external uptime monitor.

---

## 🪪 الرقم القومي والمستندات

الرقم القومي (14 رقمًا) يُقرأ أثناء الكتابة في نموذج التقديم (`src/lib/egypt/national-id.ts`):

| الأرقام | المعنى | ما يحدث |
|---|---|---|
| 1 | القرن (2 = 1900، 3 = 2000) | أي رقم آخر يُرفض فورًا |
| 2–7 | تاريخ الميلاد `YYMMDD` | يُعرض التاريخ والسن؛ التواريخ غير الموجودة أو المستقبلية تُرفض، وأقل من 18 سنة يُرفض |
| 8–9 | محافظة الميلاد | تُعرض من جدول المحافظات (`88` = خارج الجمهورية) |
| 13 | النوع (فردي = ذكر) | يُعرض |
| 14 | رقم التحقق (mod-11) | عدم التطابق **تحذير فقط** لأن الخوارزمية غير منشورة رسميًا |

السيرفر يعيد القراءة في `POST /api/applicants` ويخزّن `birth_date` و`gender` و`governorate_code` بنفسه؛
لا يثق بأي قيمة من المتصفح. الأرقام العربية (٠١٢) ورقم الموبايل بصيغة `+20` مقبولان.

المستندات (`src/lib/documents.ts`):

| المستند | مطلوب | التاريخ |
|---|---|---|
| البطاقة الشخصية (وجه + ظهر) | للتقديم | — |
| رخصة القيادة | قبل التفعيل (لا تُطلب للدراجة) | انتهاء؛ تنبيه قبل 30 يومًا |
| الفيش الجنائي | قبل التفعيل | إصدار |

- المتصفح يعيد ترميز الصور كـ JPEG (أقصى ضلع 2560px، بدون EXIF/GPS)، والسيرفر يتحقق من نوع الملف من
  بايتاته (JPEG/PNG/WebP/PDF حتى 8 MB) ويحذف بيانات الصور الوصفية مرة أخرى (`src/lib/uploads/`).
- الملفات لا تُخدم أبدًا برابط عام: `/api/files/[fileId]` يقبل روابط موقّعة قصيرة العمر فقط
  (`src/lib/security/signing.ts`، المفتاح من `APP_SECRET`).
- المندوب يرفع ويستبدل مستنداته من بوابة المتابعة بعد تسجيل الدخول (جلسة موقّعة لمدة ساعتين)،
  وكل رفع يترك ملاحظة داخلية للفريق. الفريق يرفع ويعاين من ملف المتقدم في لوحة Kanban.
- التخزين حاليًا في ذاكرة السيرفر مع البيانات التجريبية (`src/lib/storage.ts`)؛ للانتقال إلى Supabase
  Storage (bucket خاص) أعد كتابة الدوال الأربع هناك فقط. المخطط في `supabase/migrations/0002_identity_documents.sql`.

---

## 💰 المشاريع والفروع والمرتبات

**المشاريع والفروع** (`/dashboard/settings?tab=projects`): المشروع هو العميل (مثل Amazon Now) وله شروط
محاسبة افتراضية؛ الفرع يتبع منطقة خدمة ويمكن أن يرث شروط المشروع أو يحدد شروطه الخاصة. الفريق يعيّن
المندوب على مشروع وفرع ويغيّر منطقته من ملفه في لوحة Kanban (قسم «العمل»).

**شروط المحاسبة** (`PayTerms`): يومية اختيارية تُدفع عن كل يوم فيه طلبات + عمولة للطلب النهاري + عمولة
مختلفة للطلب الليلي (الفرع يحدد نافذة النهار). كل الأموال أعداد صحيحة بالقرش (`100 = 1 ج.م`) حتى لا
تتراكم أخطاء الكسور العشرية (`src/lib/money.ts`).

**الأسبوع** من الأحد إلى السبت ويُعرّف بتاريخ الأحد (`week_start`). التقفيلة الواحدة لكل مندوب لكل أسبوع
تخزّن نسخة من الشروط وقت الحساب (`terms_snapshot`)، فتغيير شروط الفرع لاحقًا لا يغيّر أسابيع محفوظة.

**إدخال الأسبوع يدوي** الآن من `/dashboard/payroll`، وحقوله مصممة لتطابق استيراد Excel لاحقًا:

| العمود | المعنى |
|---|---|
| `applicant_id` / كود التقديم | المندوب |
| `week_start` | أحد الأسبوع `YYYY-MM-DD` |
| `date`, `day_orders`, `night_orders` | لكل يوم: الطلبات داخل نافذة النهار وخارجها |
| `tips`, `distance`, `client_bonus`, `company_bonus`, `other` (+ `other_note`) | مبالغ أسبوعية بالجنيه |
| `deductions[]` (`label`, `amount`, `reason`) | خصومات مكتوبة |

**دورة حياة التقفيلة**: `draft` (الفريق فقط) → `published` (المندوب يراها «قيد الدفع») → `paid` (مقفولة).
التعديل بعد النشر مسموح ويظهر للمندوب كـ «تم التحديث»؛ المدفوعة تُعاد فتحها بسبب مكتوب. كشف الدفع
(`/api/payroll/weeks/[weekStart]/payout-sheet`) يجمّع المنشورة حسب طريقة القبض (فودافون كاش، إنستاباي،
كاش، بنك).

**الخدمات الاختيارية** (تأمين صحي، صندوق طوارئ…) يعرّفها الفريق برسم أسبوعي، والمندوب يشترك ويلغي من
البورتال؛ التغيير يسري على الأسبوع الحالي إن لم تُنشر تقفيلته بعد، وإلا من الأسبوع القادم. الرسوم تُنسخ
إلى التقفيلة عند حفظها (`service_fees`).

المحرّك الحسابي في `src/lib/payroll/engine.ts` (دوال نقية بلا استيرادات، تعمل تحت `node --test`)،
قواعد التحقق في `rules.ts`، والعمليات في `service.ts`. المخطط لـ Supabase في
`supabase/migrations/0003_projects_payroll.sql`.

## 📱 بورتال المندوب (PWA)

الفريق ينشئ حساب البورتال من ملف المتقدم (قسم «حساب البورتال»): اسم مستخدم فريد داخل الشركة
(`^[a-z0-9][a-z0-9._]{3,23}$`) وكلمة مرور لمرة واحدة من 10 أحرف تُعرض مرة واحدة فقط؛ المندوب يغيّرها في
أول دخول. كلمات المرور مخزّنة بـ scrypt من `node:crypto` (`src/lib/security/password.ts`).

الجلسة cookie موقّعة `HttpOnly` لمدة 30 يومًا (`createPortalToken` في `src/lib/security/signing.ts`)،
وتوقيعها يشمل hash كلمة المرور، فتغييرها يخرج كل الأجهزة الأخرى. بوابة المتابعة القديمة (كود + موبايل +
كلمة مرور) تبقى للمتقدمين غير المفعّلين، وتعرض رابط البورتال لمن لديه حساب.

التبويبات: **الرئيسية** (آخر تقفيلة، قيد الدفع، تنبيه بتقفيلة جديدة أو محدّثة) · **الحسابات** (كل
التقفيلات المنشورة والمدفوعة بالتفاصيل: الأيام، البنود، الخصومات، طريقة الدفع) · **الخدمات**
(اشتراك/إلغاء) · **حسابي** (البيانات، طريقة القبض، المستندات، تغيير كلمة المرور، خروج).

PWA: manifest لكل شركة بلونها (`/v/[slug]/portal/manifest.webmanifest`)، أيقونات في `public/icons/`،
و`public/sw.js` بنطاق `/v/` يخزّن ملفات البناء والأيقونات فقط ولا يلمس `/api/` ولا الصفحات، ويعرض
شاشة «لا يوجد اتصال» عند انقطاع الشبكة. إشعار التثبيت يظهر في الرئيسية (Chrome/Edge عبر
`beforeinstallprompt`، وإرشاد «إضافة إلى الشاشة الرئيسية» في Safari).

> ضع `APP_SECRET` (32 حرفًا أو أكثر) في `.env.local` قبل النشر؛ بدونه يُولَّد مفتاح عشوائي لكل تشغيل
> وتنتهي كل جلسات البورتال مع إعادة تشغيل السيرفر.

---

## 🏗️ البنية المعمارية

```
src/
├── app/                    # Next.js App Router
│   ├── (site)/             # Platform website: / and /[slug], rendered from published content
│   ├── sitemap.ts robots.ts # Visible website pages; crawlers kept out of /admin, /dashboard, /api
│   ├── admin/              # Module 1: Platform console (operator session required)
│   │   ├── (auth)/         # login, change-password (no sidebar, no session)
│   │   ├── (console)/      # overview, tenants (+ new, [id], [id]/entitlements), plans, coupons, billing, staff, activity, settings, website (+ leads)
│   │   └── (preview)/      # website/preview/[[...slug]]: the website draft, without the console chrome
│   ├── dashboard/          # Module 2: Vendor Dashboard + Kanban CRM (team session required)
│   │   ├── (auth)/         # login, change-password (no sidebar, no session)
│   │   └── (app)/          # overview, pipeline, payroll (Module 5), settings — layout calls requireStaffPage()
│   ├── v/[slug]/           # Module 3: Public Landing Page
│   │   ├── track/          # Module 4: Applicant Tracking Portal
│   │   └── portal/         # Module 6: Courier Portal (PWA): login, home, earnings, services, account
│   └── api/                # Route handlers (thin wrappers over repository.ts)
│       ├── admin/          # Platform console: operators, tenants, subscriptions, payments, entitlements, plans, coupons, support sessions, site (editor)
│       ├── site/           # Public: website images (GET media/[id]) and contact requests (POST leads)
│       ├── staff/          # Team login/logout/password (signed cookie session)
│       ├── supervisors/    # Team members: create (one-time password), edit, roles, deactivate, reset password
│       ├── projects/ branches/ services/   # Projects, branches, optional services (team)
│       ├── payroll/        # Payslips, status actions, week data, payout sheet CSV
│       └── portal/         # Courier login/logout/password, subscriptions, payout method
├── components/
│   ├── admin/              # Platform console: table kit, tenants table, tenant sections, onboarding wizard, attention queue, editors
│   │   └── site/           # Website editor: pages, sections, schema-driven fields, settings, preview frame, versions, leads
│   ├── site/               # Website renderers: one per section type, header, footer, pricing, contact form
│   ├── brand/              # Wordmark (the eCourier logo, pure type)
│   ├── ui/                 # Design-system primitives (Button, Card, Badge, Alert, Input, Pattern…)
│   ├── dashboard/          # Kanban board, applicant drawer, settings panels, projects/services managers
│   ├── payroll/            # Payroll page, week entry sheet, payslip lines, pay-terms editor
│   ├── portal/             # Courier portal shell, nav, login, payslip cards, services, account
│   ├── landing/            # Tenant application page, tracking UI, schema-driven content editor renderers
│   └── documents/          # Document list, previews, lightbox, upload panel (team + applicant)
├── lib/
│   ├── repository.ts       # ⭐ Data access layer — swap mock ↔ Supabase here
│   ├── mockData.ts         # Seeded demo data (Arabic, valid synthetic national IDs)
│   ├── calculator.ts       # calculateWeeklyEarnings() / generateAppCode()
│   ├── money.ts            # Integer piasters ↔ text (formatPiasters, parseEgpToPiasters)
│   ├── payroll/            # engine.ts (pure calculation), rules.ts (validation), service.ts, format.ts, payout-sheet.ts
│   ├── portal/             # Courier session (cookie), paths, data readers, subscription rules
│   ├── staff/              # Team session (requireStaff / requireStaffPage), roles → permissions, team validation
│   ├── platform/           # Console: operator session (requireAdmin), audited services, pure billing/entitlement/coupon/onboarding rules
│   ├── landing/            # Tenant landing defaults, validation, section order and visible navigation
│   ├── site/               # Website CMS: types, section schemas, validator, link rules, operations, seed (pure); store, media, service (server)
│   ├── branding/           # Tenant logo storage (served by GET /api/vendors/[id]/logo)
│   ├── egypt/              # national-id.ts (parse + live preview), mobile.ts, digits.ts
│   ├── applicant-rules.ts  # Validation messages shared by the form and the API
│   ├── documents.ts        # Document types, requirements per vehicle, expiry statuses
│   ├── documents-server.ts # Signed document views + one checked upload
│   ├── uploads/            # Size limits, magic-byte sniffing, metadata stripping, browser helpers
│   ├── storage.ts          # Private file storage (in-memory today; swap for a private bucket)
│   ├── security/           # HMAC signing (file links, tracking + portal sessions), scrypt passwords, failure limiter
│   ├── supabaseClient.ts   # Lazy Supabase client (used once configured)
│   └── utils.ts
└── types/
    └── index.ts            # Shared TS types mirroring the DB schema

public/
├── icons/                  # Portal PWA icons (192, 512, maskable, apple-touch)
└── sw.js                   # Portal service worker (scope /v/; assets only, never /api/)

supabase/
└── migrations/
    ├── 0001_init.sql                 # Full Postgres schema (7 tables)
    ├── 0002_identity_documents.sql   # Derived identity columns, uniqueness, governorates, document index
    ├── 0003_projects_payroll.sql     # Projects, branches, pay terms, payslips, services, subscriptions, portal accounts
    ├── 0005_supervisor_roles.sql     # Team roles, is_active/is_owner, dashboard passwords, unique login email
    ├── 0006_platform_admin.sql       # Operators, audit log, plans, subscriptions, overrides, coupons, payments in piasters
    ├── 0007_site_cms.sql             # Website content, versions, leads and public marketing media
    ├── 0008_server_only_rls.sql       # Server-only RLS and the private identity/logo bucket
    ├── 0009_audit_vendor_id_text.sql # Current prefixed tenant IDs plus future UUID strings
    ├── 0010_repository_state.sql      # Versioned, optimistic-CAS persistence for the repository contract
    ├── 0011_rate_limits.sql           # Shared HMAC-keyed login and lead limits
    ├── 0012_atomic_rate_limit.sql     # Atomic increments under concurrent failures
    ├── 0013_site_document_initializer.sql # Primary-consistent first CMS read
    ├── 0014_repository_state_initializer.sql # Primary-consistent first repository read
    └── 0015_vendor_landing_content.sql # Normalized tenant landing-content/logo columns

scripts/
├── backup-supabase.mjs               # Sensitive local export of all tables and Storage objects
├── db-push.mjs                       # Refuses every project ref except eCourier
├── smoke-rbac.mjs                    # Permission smoke test against a running dev server
├── smoke-admin.mjs                   # Platform console smoke test against a running dev server
└── smoke-site.mjs                    # Website and editor smoke test against a running dev server

.data/                                # Git-ignored mock storage that survives restarts (site/: content, leads, media)
```

### طبقة الوصول للبيانات (Repository Pattern)

Every page reads and writes through `src/lib/repository.ts`. In `mock` mode it uses the original
process-local demo data, which a production server refuses to serve (see "Production guardrails"). In `supabase` mode every operation uses `repository_state`, a versioned
JSONB document; writes use compare-and-swap so one Vercel Function cannot silently overwrite
another Function's change. Platform operators, the audit trail and the website CMS use dedicated
tables, and files use Supabase Storage. This is appropriate for the current production trial;
splitting `repository_state` into the normalized tables is the next scaling step, not a requirement
for durable data today.

### Supabase connection

The current project is `rxfsihfddvjyzzmbjupg` in Frankfurt. On a new checkout:

```bash
supabase login
supabase link --project-ref rxfsihfddvjyzzmbjupg
npm run db:push:dry
npm run db:push
```

Browser roles have no table policies and the privileges of `anon` and `authenticated` are revoked.
Only server Route Handlers use `SUPABASE_SERVICE_ROLE_KEY`. Because every query uses that key,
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

## 🎨 نظام التصميم (eCourier)

الألوان معرّفة كـ CSS variables في `src/app/globals.css` وتُقرأ في `tailwind.config.ts`. لوحة الألوان
مغلقة: أي لون من خارجها (مثل `bg-red-500`) لن يُولَّد، فاستخدم هذه الـ tokens فقط.

**الألوان (نسبة 60-25-10-5):**

| Token | القيمة | الاستخدام |
|---|---|---|
| `background` / `card` / `muted` / `border` | Slate `#F8FAFC` / `#FFFFFF` / `#F1F5F9` / `#E2E8F0` | 60%: الخلفيات والهيكل |
| `navy` / `foreground` | Deep Navy `#0B132B` | 25%: النصوص، السايدبار، الأقسام الداكنة |
| `brand` | Electric Orange `#FF5A1F` (نص صغير: `brand-strong` `#C23B0A`) | 10%: الأزرار الأساسية والتمييز |
| `teal` | Active Teal `#14B8A6` | 5%: التحقق والحالات الحية |
| `success` / `warning` / `danger` / `info` | `#22C55E` / `#F59E0B` / `#EF4444` / `#0EA5E9` | مقبول / قيد المراجعة / مرفوض / طلب جديد |
| `primary` | يساوي `brand`، وفي صفحات الشركات يساوي لون الشركة | لون الإجراء (أزرار، focus، اختيار) |

كل لون حالة له `-soft` (خلفية) و`-strong` (نص بتباين 4.5:1 على الخلفية).

مراحل المتقدم: جديد = `info`، قيد المراجعة = `warning`، مستندات مطلوبة = `urgent` (برتقالي)،
التدريب والمقابلة = `teal`، تم التفعيل = `success`، مرفوض = `danger` (`src/lib/constants.ts`).

**صفحات الشركات:** الصفحتان `/v/[slug]` و`/track` داخل `vendorThemeStyle(vendor.theme_color)`
(`src/lib/utils.ts`)، فتأخذ `bg-primary` و`text-primary-strong` و`ring` لون الشركة تلقائيًا.

**الخط:** Inter للنص اللاتيني والأرقام، وIBM Plex Sans Arabic للعربي (لا يحتوي Inter على حروف عربية).

| Token | الحجم / الوزن | الاستخدام |
|---|---|---|
| `text-display` | 44 / 800 | عنوان الصفحات الرئيسية (`text-h1` على الموبايل) |
| `text-h1` | 32 / 700 | عناوين الأقسام والصفحات، والأرقام الكبيرة |
| `text-h2` | 24 / 600 | عناوين فرعية |
| `text-h3` | 18 / 600 | عنوان الكارت |
| `text-body` | 16 / 400 | النص الأساسي، والأزرار، والحقول |
| `text-small` | 14 / 400 | نص ثانوي، والجداول |
| `text-caption` | 12 / 600 | الشارات، والـ labels، والتفاصيل |
| `text-numeric` | 22 / 700 | المبالغ |

**الباقي (Sekka):** مسافات على شبكة 4px · Radius: `rounded-sm` 8 · `rounded-md` 12 · `rounded-lg` 20 ·
`rounded-full` · ظلال `shadow-sm/md/lg` · الحركة 150ms للتفاعل و200ms للبطاقات (`src/lib/motion.ts`) ·
Breakpoints: `sm` 640 / `lg` 1024 / `xl` 1280 (لا يوجد `md`) · أقل ارتفاع للعناصر القابلة للمس 44px.

**الشعار:** `<Wordmark />` (`src/components/brand/Wordmark.tsx`): كلمة فقط بدون أيقونة، حرف `e` برتقالي
دائمًا، و`Courier` كحلي على الخلفيات الفاتحة (`surface="light"`) وأبيض على الكحلي (`surface="dark"`).

**الخلفيات:** `<Pattern />` (route · dots · grid · chevron · parcel · tape)، نمط واحد فقط في كل صفحة
وبتباين منخفض خلف النص.

الاتجاه: **RTL** افتراضيًا (`dir="rtl" lang="ar"`).

---

## 🧮 منطق حساب الدخل

```ts
function calculateWeeklyEarnings(shiftsPerDay, daysPerWeek, settings) {
  const totalShifts = shiftsPerDay * daysPerWeek;
  const baseSalary = totalShifts * settings.base_shift_rate;
  const orderBonus = totalShifts * settings.avg_orders_per_shift * settings.per_order_bonus;
  const peakBonus = daysPerWeek * settings.peak_hour_bonus;
  return { baseSalary, orderBonus, peakBonus, totalWeekly: baseSalary + orderBonus + peakBonus };
}
```

موجودة في `src/lib/calculator.ts` ومستخدمة في حاسبة الدخل التفاعلية بصفحة التقديم.

---

## 🛠️ التقنيات

Next.js 14 (App Router) · React 18 · TypeScript · Tailwind CSS · Framer Motion ·
@dnd-kit (Kanban Drag & Drop) · lucide-react · Supabase (جاهز للربط)
