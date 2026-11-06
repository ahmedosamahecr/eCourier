# Port from Couriers System: national ID reading + courier documents

Source reviewed: `C:\Users\aohijazi\Desktop\New folder\Couriers System`
- `src/lib/egypt/national-id.ts` (parse 14 digits: century, YYMMDD, governorate 8-9, gender digit 13, mod-11 check digit = soft warning)
- `src/lib/egypt/mobile.ts`, `digits.ts` (Arabic-Indic digits, +20/0020 prefixes)
- `prisma/seed-data.ts` (governorate codes, document types: ID front/back required, license EXPIRY, criminal record ISSUE)
- `src/features/riders/documents.ts` (status valid/expiring(30d)/expired/missing/notUploaded)
- `src/lib/uploads/*` (8 MB, magic-byte sniff JPEG/PNG/WebP/PDF, metadata stripped), `src/lib/storage/*` (private storage, signed 5-min links), `src/components/patterns/file-drop.tsx` (drag/drop, picker, camera, preview)

## Decisions for DeliveryFlow
- No new npm packages (installs blocked): no sharp/zod. Images re-encoded to JPEG in the browser (canvas: upright, <=2560px, no EXIF/GPS); server re-checks bytes and strips JPEG APPn/COM, PNG text/eXIf/tIME, WebP EXIF/XMP.
- Files kept in process memory (same lifecycle as the in-memory repository), behind `src/lib/storage.ts`; 256 MB cap. Served only by `/api/files/[fileId]` with HMAC-signed short-lived links (`APP_SECRET`, dev fallback = random per process).
- Repository db moved to a `globalThis` singleton so pages and route handlers share one store.
- National ID: parsed live while typing (birth date after 7 digits, governorate after 9, gender after 13, check digit at 14). Hard errors: format, century, impossible/future date, age < 18. Soft: check digit mismatch, unknown governorate code.
- Mobile: accepts +20/0020/20/0 prefixes, spaces, Arabic-Indic digits; stored as `01XXXXXXXXX`.
- Duplicates: same vendor + same national ID or phone -> 409 with link to tracking page.
- Documents: ID front + back required to apply; driving license (expiry date) required before activation, hidden for bicycle; criminal record (issue date) required before activation.
- Application form: 4 steps (personal + ID preview, vehicle/zone, documents, review + password); submitted as one multipart request with upload progress.
- Tracking portal: login returns a signed applicant token (2 h); applicant uploads/replaces documents; each upload leaves an internal note for the team.
- Vendor drawer: derived identity (birth date, age, gender, governorate), document previews (lightbox), upload/replace. Kanban card shows doc completeness + expiry warnings; pipeline filter by documents; search by national ID; overview card for document alerts.

## Progress
- [x] lib: digits, national-id, mobile, applicant-rules, documents
- [x] lib: uploads (limits, sniff, sanitize, process, client), storage, signing, request guards, rate limit
- [x] types + mockData + repository (globalThis store, duplicates, setApplicantDocument, SET NULL on zone/supervisor delete)
- [x] API: applicants (multipart), track (+token, rate limit), track/documents, applicants/[id]/documents, files/[fileId], supervisors (phone normalize)
- [x] UI: FileDrop, NationalIdField, documents components, ApplicationForm (4 steps), TrackingPortal (uploads), drawer (identity + docs), board (docs chip/filter/ID search), overview (document alerts)
- [x] copy, README, .env.example, migration 0002
- [x] verify: tsc clean, isolated production build clean (lint + types), smoke test 26/26 against `next start`
      (validation, duplicate 409, cross-site 403, byte sniffing 415, EXIF stripped, signed links, portal login + upload, no identity leak)
- [ ] not done (needs a browser): visual check of the live ID preview animation and the camera button on a phone
