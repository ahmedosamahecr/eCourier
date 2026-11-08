/**
 * Website storage while the app runs on mock data (design.md D6): JSON files under .data/site/
 * (gitignored), so content, images and leads survive a dev-server restart. Writes are atomic
 * (temp file, then rename) and serialized by an in-process lock; reads come from a cache kept on
 * globalThis, which survives hot reload. Supabase replaces this later (0007_site_cms.sql).
 * Server only.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import type { SiteDocument, SiteLead } from './types';
import { defaultSiteContent } from './seed';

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

export async function readSiteDocument(): Promise<SiteDocument> {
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

export async function saveSiteDocument(document: SiteDocument): Promise<void> {
  await writeAtomic(CONTENT_FILE, JSON.stringify(document));
  state.document = document;
}

export async function readLeads(): Promise<SiteLead[]> {
  if (state.leads) return state.leads;
  state.leads = (await readJsonFile<SiteLead[]>(LEADS_FILE)) ?? [];
  return state.leads;
}

export async function saveLeads(leads: SiteLead[]): Promise<void> {
  const capped = leads.slice(0, MAX_LEADS);
  await writeAtomic(LEADS_FILE, JSON.stringify(capped));
  state.leads = capped;
}

/** Runs read-modify-write cycles one at a time within this process. */
export function withSiteLock<T>(task: () => Promise<T>): Promise<T> {
  const run = state.queue.then(task, task);
  state.queue = run.catch(() => undefined);
  return run;
}
