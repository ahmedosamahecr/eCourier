-- ============================================================
-- eCourier — Identity read from the national ID + courier documents
-- Mirrors src/types/index.ts (Applicant, ApplicantDocument)
-- ============================================================

-- 1. Identity derived from the 14-digit national ID (never typed by the applicant)
ALTER TABLE applicants
    ADD COLUMN birth_date DATE,
    ADD COLUMN gender VARCHAR(10),              -- 'male' | 'female' (13th digit: odd = male)
    ADD COLUMN governorate_code VARCHAR(2);     -- digits 8-9; '88' = born abroad

ALTER TABLE applicants
    ADD CONSTRAINT applicants_national_id_format CHECK (national_id ~ '^[23][0-9]{13}$'),
    ADD CONSTRAINT applicants_phone_format CHECK (phone ~ '^01[0125][0-9]{8}$'),
    ADD CONSTRAINT applicants_gender CHECK (gender IN ('male', 'female'));

-- One application per national ID and per phone within a company
CREATE UNIQUE INDEX applicants_vendor_national_id_key ON applicants(vendor_id, national_id);
CREATE UNIQUE INDEX applicants_vendor_phone_key ON applicants(vendor_id, phone);

-- 2. Documents
-- applicants.documents (JSONB) keeps the current document per type:
--   { "<type>": { "file_id", "mime_type", "size_bytes", "original_name", "uploaded_at",
--                 "uploaded_by": "applicant" | "vendor", "expires_on", "issued_on" } }
-- Types: national_id_front, national_id_back (required to apply),
--        driving_license (expiry date; not asked for bicycles), criminal_record (issue date).
-- File bytes belong in a PRIVATE storage bucket keyed by file_id; they are served only through
-- /api/files/[fileId] with a signed, short-lived link. Never give the bucket a public URL.

-- Dates are normalized as YYYY-MM-DD, so indexing the JSON text is chronological and avoids
-- PostgreSQL's non-immutable text-to-date cast in an index expression.
CREATE INDEX idx_applicants_license_expiry
    ON applicants ((documents -> 'driving_license' ->> 'expires_on'))
    WHERE documents ? 'driving_license';

-- 3. Governorate lookup (digits 8-9 of the national ID), editable by the platform admin
CREATE TABLE governorates (
    code VARCHAR(2) PRIMARY KEY,
    name_ar VARCHAR(100) NOT NULL
);

INSERT INTO governorates (code, name_ar) VALUES
    ('01', 'القاهرة'), ('02', 'الإسكندرية'), ('03', 'بورسعيد'), ('04', 'السويس'),
    ('11', 'دمياط'), ('12', 'الدقهلية'), ('13', 'الشرقية'), ('14', 'القليوبية'),
    ('15', 'كفر الشيخ'), ('16', 'الغربية'), ('17', 'المنوفية'), ('18', 'البحيرة'),
    ('19', 'الإسماعيلية'), ('21', 'الجيزة'), ('22', 'بني سويف'), ('23', 'الفيوم'),
    ('24', 'المنيا'), ('25', 'أسيوط'), ('26', 'سوهاج'), ('27', 'قنا'), ('28', 'أسوان'),
    ('29', 'الأقصر'), ('31', 'البحر الأحمر'), ('32', 'الوادي الجديد'), ('33', 'مطروح'),
    ('34', 'شمال سيناء'), ('35', 'جنوب سيناء'), ('88', 'خارج الجمهورية');
