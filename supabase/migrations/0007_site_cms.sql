-- 0007: the platform website's content, versions, contact requests and images
-- (.kiro/specs/platform-website-cms/design.md D4, D6, D7, D14).
--
-- Not wired yet: while NEXT_PUBLIC_DATA_SOURCE=mock, src/lib/site/store.ts keeps the same data in
-- .data/site/. The content is one document validated by src/lib/site/validate.ts before every write,
-- so the columns hold JSON rather than one table per section type.

-- 1. The single website document: the draft being edited and the live copy.
CREATE TABLE site_documents (
  id TEXT PRIMARY KEY DEFAULT 'main' CHECK (id = 'main'),
  draft JSONB NOT NULL CHECK (jsonb_typeof(draft) = 'object'),
  draft_revision INTEGER NOT NULL DEFAULT 1 CHECK (draft_revision >= 1),
  draft_updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  draft_updated_by VARCHAR(255),
  published JSONB NOT NULL CHECK (jsonb_typeof(published) = 'object'),
  published_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  published_by VARCHAR(255) NOT NULL DEFAULT 'system'
);

-- 2. Every publish, newest first in the editor; the service keeps the latest 20.
CREATE TABLE site_versions (
  id TEXT PRIMARY KEY,
  content JSONB NOT NULL CHECK (jsonb_typeof(content) = 'object'),
  note VARCHAR(300),
  published_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  published_by VARCHAR(255) NOT NULL
);
CREATE INDEX site_versions_published_at ON site_versions (published_at DESC);

-- 3. Request-a-demo submissions from the contact form.
CREATE TABLE site_leads (
  id TEXT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  company VARCHAR(80) NOT NULL,
  phone VARCHAR(11) NOT NULL CHECK (phone ~ '^01[0125][0-9]{8}$'),
  email VARCHAR(120),
  fleet_size VARCHAR(20),
  message VARCHAR(1000),
  page VARCHAR(64) NOT NULL DEFAULT '/',
  status VARCHAR(10) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'closed')),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_by VARCHAR(255)
);
CREATE INDEX site_leads_created_at ON site_leads (created_at DESC);

-- 4. Server access only (service role), like the platform tables in 0006. The public form posts to
--    the app's route handler, which validates and rate-limits before inserting.
ALTER TABLE site_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_leads ENABLE ROW LEVEL SECURITY;

-- 5. Images: a public bucket (marketing images are meant to be seen). Uploads come only from the
--    server after the magic-byte check; JPEG, PNG and WebP; 5 MB.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('site-media', 'site-media', TRUE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;
