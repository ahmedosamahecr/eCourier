/**
 * Website persistence. Local mock mode uses atomic JSON files under .data/site/. Supabase mode uses
 * the server-only site_documents, site_versions and site_leads tables; public reads never write to
 * Vercel's deployment filesystem.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import type { SiteDocument, SiteLead } from './types';
import { defaultSiteContent } from './seed';
import { getSupabaseServerClient, usesSupabaseDataSource } from '../supabaseServer.ts';

export const SITE_DATA_DIR = path.join(process.cwd(), '.data', 'site');
export const SITE_MEDIA_DIR = path.join(SITE_DATA_DIR, 'media');
const CONTENT_FILE = path.join(SITE_DATA_DIR, 'content.json');
const LEADS_FILE = path.join(SITE_DATA_DIR, 'leads.json');
export const MAX_LEADS = 2000;

/** Vercel's deployed bundle is read-only; Supabase replaces this file store for production writes. */
const deploymentFileStoreIsReadOnly = process.env.VERCEL === '1';

interface StoreState {
  document: SiteDocument | null;
  leads: SiteLead[] | null;
  queue: Promise<unknown>;
}

const globalStore = globalThis as typeof globalThis & { __ecourierSiteStoreV1?: StoreState };
const state: StoreState = (globalStore.__ecourierSiteStoreV1 ??= { document: null, leads: null, queue: Promise.resolve() });

export function newSiteId(prefix: string): string {
  return `${prefix}-${randomBytes(6).toString('hex')}`;
}

async function writeAtomic(file: string, data: string): Promise<void> {
  if (deploymentFileStoreIsReadOnly) {
    throw new Error('The website file store is read-only on Vercel; production writes require Supabase.');
  }
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${randomBytes(4).toString('hex')}.tmp`;
  await fs.writeFile(temp, data, 'utf8');
  await fs.rename(temp, file);
}

/** A file that exists but does not parse is moved aside, never overwritten. */
async function readJsonFile<T>(file: string): Promise<T | null> {
  let raw: string;
  try {
    raw = await fs.readFile(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    await fs.rename(file, `${file}.corrupt-${Date.now()}`).catch(() => undefined);
    return null;
  }
}

function initialDocument(): SiteDocument {
  const content = defaultSiteContent();
  const now = new Date().toISOString();
  return {
    draft: structuredClone(content),
    draft_revision: 1,
    draft_updated_at: now,
    draft_updated_by: null,
    published: content,
    published_at: now,
    published_by: 'system',
    versions: [{ id: 'ver-initial', content: structuredClone(content), note: 'المحتوى الافتراضي', published_at: now, published_by: 'system' }],
  };
}

function siteDocumentRow(document: SiteDocument) {
  return {
    id: 'main',
    draft: document.draft,
    draft_revision: document.draft_revision,
    draft_updated_at: document.draft_updated_at,
    draft_updated_by: document.draft_updated_by,
    published: document.published,
    published_at: document.published_at,
    published_by: document.published_by,
  };
}

async function readSupabaseDocument(): Promise<SiteDocument> {
  const client = getSupabaseServerClient();
  const [documentResult, versionsResult] = await Promise.all([
    client.from('site_documents').select('*').eq('id', 'main').maybeSingle(),
    client.from('site_versions').select('*').order('published_at', { ascending: false }).limit(20),
  ]);
  if (documentResult.error) throw new Error(`Could not read website document (${documentResult.error.code ?? 'unknown'}).`);
  if (versionsResult.error) throw new Error(`Could not read website versions (${versionsResult.error.code ?? 'unknown'}).`);
  if (documentResult.data && (versionsResult.data ?? []).length > 0) {
    const { id: _id, ...row } = documentResult.data;
    return { ...(row as Omit<SiteDocument, 'versions'>), versions: versionsResult.data as SiteDocument['versions'] };
  }

  // Create and read on the primary in one transaction. This also handles a brief replica lag after
  // another Function wins the first insert, and repairs a document with no initial version.
  const initial = initialDocument();
  const initialized = await client.rpc('site_document_get_or_create', {
    p_document: siteDocumentRow(initial),
    p_version: initial.versions[0],
  });
  if (initialized.error || !initialized.data) {
    throw new Error(`Could not initialize website document (${initialized.error?.code ?? 'unknown'}).`);
  }
  const { id: _id, versions, ...row } = initialized.data as Record<string, unknown>;
  return { ...(row as Omit<SiteDocument, 'versions'>), versions: (versions ?? []) as SiteDocument['versions'] };
}

export async function readSiteDocument(): Promise<SiteDocument> {
  if (usesSupabaseDataSource()) return readSupabaseDocument();
  if (state.document) return state.document;
  const stored = await readJsonFile<SiteDocument>(CONTENT_FILE);
  if (stored && stored.draft && stored.published && Array.isArray(stored.versions)) {
    state.document = stored;
  } else {
    state.document = initialDocument();
    // A read must never try to initialize Vercel's read-only deployment filesystem. The bundled
    // seed remains usable until the production Supabase store is connected.
    if (!deploymentFileStoreIsReadOnly) await writeAtomic(CONTENT_FILE, JSON.stringify(state.document));
  }
  return state.document;
}

/** Returns false when another server changed the draft revision first. */
export async function saveSiteDocument(document: SiteDocument, expectedRevision = document.draft_revision): Promise<boolean> {
  if (usesSupabaseDataSource()) {
    const client = getSupabaseServerClient();
    const saved = await client
      .from('site_documents')
      .update(siteDocumentRow(document))
      .eq('id', 'main')
      .eq('draft_revision', expectedRevision)
      .select('id')
      .maybeSingle();
    if (saved.error) throw new Error(`Could not save website document (${saved.error.code ?? 'unknown'}).`);
    if (!saved.data) return false;

    const versions = await client.from('site_versions').upsert(document.versions, { onConflict: 'id' });
    if (versions.error) throw new Error(`Could not save website versions (${versions.error.code ?? 'unknown'}).`);
    const current = await client.from('site_versions').select('id').order('published_at', { ascending: false });
    if (current.error) throw new Error(`Could not trim website versions (${current.error.code ?? 'unknown'}).`);
    const keep = new Set(document.versions.map((version) => version.id));
    const remove = (current.data ?? []).map((version) => version.id as string).filter((id) => !keep.has(id));
    if (remove.length > 0) {
      const removed = await client.from('site_versions').delete().in('id', remove);
      if (removed.error) throw new Error(`Could not trim website versions (${removed.error.code ?? 'unknown'}).`);
    }
    return true;
  }
  await writeAtomic(CONTENT_FILE, JSON.stringify(document));
  state.document = document;
  return true;
}

export async function countNewLeads(): Promise<number> {
  if (usesSupabaseDataSource()) {
    const { count, error } = await getSupabaseServerClient().from('site_leads').select('id', { head: true, count: 'exact' }).eq('status', 'new');
    if (error) throw new Error(`Could not count new website leads (${error.code ?? 'unknown'}).`);
    return count ?? 0;
  }
  return (await readLeads()).filter((lead) => lead.status === 'new').length;
}

export async function readLeads(): Promise<SiteLead[]> {
  if (usesSupabaseDataSource()) {
    const { data, error } = await getSupabaseServerClient().from('site_leads').select('*').order('created_at', { ascending: false }).limit(MAX_LEADS);
    if (error) throw new Error(`Could not read website leads (${error.code ?? 'unknown'}).`);
    return (data ?? []) as SiteLead[];
  }
  if (state.leads) return state.leads;
  state.leads = (await readJsonFile<SiteLead[]>(LEADS_FILE)) ?? [];
  return state.leads;
}

export async function saveLeads(leads: SiteLead[]): Promise<void> {
  const capped = leads.slice(0, MAX_LEADS);
  if (usesSupabaseDataSource()) {
    const client = getSupabaseServerClient();
    if (capped.length > 0) {
      const saved = await client.from('site_leads').upsert(capped, { onConflict: 'id' });
      if (saved.error) throw new Error(`Could not save website leads (${saved.error.code ?? 'unknown'}).`);
    }
    const overflow = await client.from('site_leads').select('id').order('created_at', { ascending: false }).range(MAX_LEADS, MAX_LEADS + 999);
    if (overflow.error) throw new Error(`Could not trim website leads (${overflow.error.code ?? 'unknown'}).`);
    const ids = (overflow.data ?? []).map((lead) => lead.id as string);
    if (ids.length > 0) {
      const removed = await client.from('site_leads').delete().in('id', ids);
      if (removed.error) throw new Error(`Could not trim website leads (${removed.error.code ?? 'unknown'}).`);
    }
    return;
  }
  await writeAtomic(LEADS_FILE, JSON.stringify(capped));
  state.leads = capped;
}

/** Runs read-modify-write cycles one at a time within this process; DB revision checks cover others. */
export function withSiteLock<T>(task: () => Promise<T>): Promise<T> {
  const run = state.queue.then(task, task);
  state.queue = run.catch(() => undefined);
  return run;
}
