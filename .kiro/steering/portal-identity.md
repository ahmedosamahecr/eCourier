---
inclusion: fileMatch
fileMatchPattern: 'src/app/v/**/*.tsx|src/lib/portal/**/*.ts|src/lib/security/**/*.ts|src/lib/egypt/**/*.ts|src/lib/documents.ts|supabase/migrations/0002*.sql'
---

# بوابة المندوب والهوية (Portal & Identity)

## جلسة المندوب
كوكي `ecourier_portal`، `HttpOnly`، موقّع بـ `APP_SECRET`، صالح 30 يوم
(`createPortalToken` في `src/lib/security/signing.ts`). التوقيع يشمل hash كلمة
المرور الحالية — تغيير كلمة المرور يُبطّل كل الجلسات الأخرى تلقائيًا.
اسم المستخدم: `^[a-z0-9][a-z0-9._]{3,23}$`، يُغيَّر في أول دخول فقط.

## ما يُشال دائمًا من استجابات البورتال
`password_hash`, `portal_password_hash`, `national_id`, `documents` — استخدم
`toPortalApplicant()` (`src/lib/portal/session.ts`) أو ما يعادلها. لا تُرجع
`Applicant` الكامل لأي route يخص المندوب.

## الرقم القومي (14 رقم) — `src/lib/egypt/national-id.ts`
السيرفر (`POST /api/applicants`) يعيد استخراج `birth_date`/`gender`/
`governorate_code` من الرقم نفسه ولا يثق بقيم هذه الحقول من العميل. رقم التحقق
الأخير (mod-11) تحذير غير قاطع — الخوارزمية الرسمية غير منشورة.

## المستندات (`src/lib/documents.ts`)
- البطاقة الشخصية (وجه+ظهر): مطلوبة للتقديم.
- رخصة القيادة: قبل التفعيل، غير مطلوبة للتقديم. تنتهي؛ تنبيه قبل 30 يومًا.
- الفيش الجنائي: قبل التفعيل، إصدار محدود المدة.
- الصور تُضغط لـ JPEG (أقصى ضلع 2560px، بدون EXIF/GPS)؛ السيرفر يتحقق من نوع الملف
  من بايتاته الفعلية (JPEG/PNG/WebP/PDF حتى 8MB) ويحذف بيانات الصور الوصفية
  (`src/lib/uploads/`).
- الملفات لا تُخدَّم أبدًا برابط عام: `/api/files/[fileId]` يقبل روابط موقّعة
  قصيرة العمر فقط (مفتاحها `APP_SECRET`).
- التخزين حاليًا في ذاكرة السيرفر (`src/lib/storage.ts`)؛ الانتقال لـ Supabase
  Storage (bucket خاص) بانتظار كتابة الدوال الأربعة هناك فقط. المخطط في
  `supabase/migrations/0002_identity_documents.sql`.

## بوابة المندوب (PWA)
Manifest لكل شركة (`/v/[slug]/portal/manifest.webmanifest`)، أيقونات في
`public/icons/`، و`public/sw.js` بنطاق `/v/` فقط (لا يلمس `/api/` أو الصفحات)
يعرض شاشة "لا يوجد اتصال" عند انقطاع الشبكة.

## ثغرة middleware (تذكير)
Next.js 14.2.5 لا يصلح CVE-2025-29927 — أي تحقق جلسة/صلاحية على مسارات البورتال
يجب أن يُكرَّر على مستوى Route Handler/Server Component، لا الاعتماد على
middleware فقط.
