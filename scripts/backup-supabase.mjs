#!/usr/bin/env node
/** Exports every application table and every Storage object. Output is sensitive and git-ignored. */
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const require = createRequire(import.meta.url);
require('@next/env').loadEnvConfig(process.cwd(), true, { info() {}, error() {} });

const EXPECTED_REF = 'rxfsihfddvjyzzmbjupg';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
let host = '';
try {
  host = new URL(url).hostname;
} catch {
  // Handled below.
}
if (host !== `${EXPECTED_REF}.supabase.co` || !key) {
  console.error('Refusing backup: local server credentials do not target the eCourier Supabase project.');
  process.exit(1);
}

const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const tables = [
  'super_admins',
  'vendors',
  'supervisors',
  'service_zones',
  'applicants',
  'applicant_notes',
  'payment_logs',
  'governorates',
  'projects',
  'branches',
  'optional_services',
  'service_subscriptions',
  'payslips',
  'plans',
  'coupons',
  'coupon_redemptions',
  'vendor_subscriptions',
  'tenant_entitlement_overrides',
  'platform_audit_events',
  'site_documents',
  'site_versions',
  'site_leads',
  'repository_state',
  'rate_limit_entries',
];

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const root = path.join(process.cwd(), 'backups', `ecourier-${stamp}`);
await mkdir(path.join(root, 'tables'), { recursive: true });

for (const table of tables) {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await client.from(table).select('*').range(offset, offset + 999);
    if (error) throw new Error(`Could not export table ${table} (${error.code ?? 'unknown'}).`);
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  await writeFile(path.join(root, 'tables', `${table}.json`), `${JSON.stringify(rows, null, 2)}\n`, 'utf8');
  console.log(`table ${table}: ${rows.length} rows`);
}

async function exportFolder(bucket, prefix = '') {
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await client.storage.from(bucket).list(prefix, { limit: 100, offset, sortBy: { column: 'name', order: 'asc' } });
    if (error) throw new Error(`Could not list bucket ${bucket}.`);
    const entries = data ?? [];
    for (const entry of entries) {
      const objectPath = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (!entry.id) {
        await exportFolder(bucket, objectPath);
        continue;
      }
      const downloaded = await client.storage.from(bucket).download(objectPath);
      if (downloaded.error || !downloaded.data) throw new Error(`Could not download an object from ${bucket}.`);
      const destination = path.join(root, 'storage', bucket, ...objectPath.split('/'));
      await mkdir(path.dirname(destination), { recursive: true });
      await writeFile(destination, Buffer.from(await downloaded.data.arrayBuffer()));
    }
    if (entries.length < 100) break;
  }
}

const { data: buckets, error: bucketError } = await client.storage.listBuckets();
if (bucketError) throw new Error('Could not list Storage buckets.');
for (const bucket of buckets) {
  await exportFolder(bucket.id);
  console.log(`bucket ${bucket.id}: exported`);
}

await writeFile(
  path.join(root, 'manifest.json'),
  `${JSON.stringify({ project_ref: EXPECTED_REF, exported_at: new Date().toISOString(), tables, buckets: buckets.map((bucket) => bucket.id) }, null, 2)}\n`,
  'utf8'
);
console.log(`Backup written to ${path.relative(process.cwd(), root)}`);
