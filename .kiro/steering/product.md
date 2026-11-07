---
inclusion: always
---

# eCourier (DeliveryFlow-SaaS) — المنتج

منصة SaaS عربية (RTL بالكامل) لشركات التوصيل المصرية (DSPs) — إدارة توظيف وتفعيل مناديب
التوصيل، باستخدام Next.js 14.2.5 (App Router) + React 18.3.1 + TypeScript 5.5.4.

## الهوية البصرية
- **eCourier Brand Guidelines v2.5** + مكونات وtokens من **Sekka Design System v1.0**.
- واجهة عربية RTL بالكامل — أي مكوّن جديد لازم يُختبر بـ RTL، مش LTR.

## الوحدات الستة (Modules)
| المسار | الوحدة |
|---|---|
| `/admin` | بوابة سوبر أدمن (إدارة كل الشركات/الـ vendors) |
| `/dashboard` | لوحة تحكم الشركة |
| `/dashboard/pipeline` | Kanban لإدارة المتقدمين (Drag & Drop) |
| `/dashboard/payroll` | المرتبات الأسبوعية (إدخال، نشر، تسجيل الدفع، تصدير CSV) |
| `/dashboard/settings` | إعدادات الحساب، المناطق، المشرفين، المشاريع والفروع |
| `/v/[slug]` | صفحة التقديم العامة لكل شركة |
| `/v/[slug]/track` | بوابة متابعة المتقدم |
| `/v/[slug]/portal` | بوابة المندوب (PWA) — تقفيلات أسبوعية، خدمات، حساب |

## حالة البيانات الحالية (مهم جدًا)
- **البيئة تعمل بالكامل على `NEXT_PUBLIC_DATA_SOURCE=mock`** — بيانات في الذاكرة
  (in-memory repository) وليست Supabase حقيقي. لا تفترض وجود اتصال قاعدة بيانات فعلي
  إلا بعد تأكيد أن `NEXT_PUBLIC_DATA_SOURCE=supabase`.
- يوجد spec معتمد (`.kiro/specs/production-guardrails/requirements.md`) لخطة
  "production-readiness" — ترحيل Supabase هو الـ Task 5 فيها، ولازم تراجعه قبل أي شغل
  على الاتصال الحقيقي بقاعدة البيانات.
- 3 migrations جاهزة في `supabase/migrations/` (init, identity_documents,
  projects_payroll) — الـ schema مُصممة من قبل، لسه مش مربوطة فعليًا.

## حسابات تجريبية جاهزة
- بوابة المتابعة: كود `1234` لأي متقدم تجريبي.
- بوابة المندوب: `amz1014` / `demo1234`.

## ملاحظة أمنية ثابتة
المشروع يعالج بيانات حساسة فعليًا: الرقم القومي المصري (14 رقم)، صور الهوية، بيانات
الرواتب. أي تعامل مع هذه البيانات (قراءة، تخزين، أو ربط بأدوات AI/MCP) يجب أن يتبع
القواعد في `security.md`.
