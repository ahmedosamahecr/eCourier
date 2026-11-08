import 'server-only';

import { AsyncLocalStorage } from 'node:async_hooks';
import { getSupabaseServerClient, usesSupabaseDataSource } from './supabaseServer.ts';

interface RepositoryContext {
  store: unknown;
}

const globalContext = globalThis as typeof globalThis & {
  __ecourierRepositoryContextV1?: AsyncLocalStorage<RepositoryContext>;
};
const context = (globalContext.__ecourierRepositoryContextV1 ??= new AsyncLocalStorage<RepositoryContext>());

export function currentPersistentRepositoryStore<T>(): T | undefined {
  return context.getStore()?.store as T | undefined;
}

/** A top-level repository call needs a database snapshot; nested calls reuse its snapshot. */
export function shouldUsePersistentRepositoryState(): boolean {
  return usesSupabaseDataSource() && !context.getStore();
}

interface StoredState<T> {
  version: number;
  store: T;
}

async function loadOrCreate<T>(seed: () => T): Promise<StoredState<T>> {
  const client = getSupabaseServerClient();
  const { data, error } = await client.from('repository_state').select('version,data').eq('id', 'main').maybeSingle();
  if (error) throw new Error(`Could not read repository state (${error.code ?? 'unknown'}).`);
  if (data) return { version: Number(data.version), store: structuredClone(data.data as T) };

  // Insert and read on the primary in one transaction, including when another Function wins the
  // first insert before this Function's read replica has observed it.
  const initialized = await client.rpc('repository_state_get_or_create', { p_data: structuredClone(seed()) });
  if (initialized.error || !initialized.data) {
    throw new Error(`Could not initialize repository state (${initialized.error?.code ?? 'unknown'}).`);
  }
  const row = initialized.data as { version: number | string; data: T };
  return { version: Number(row.version), store: structuredClone(row.data) };
}

/**
 * Runs one repository operation against a Postgres snapshot. A write replaces that snapshot only
 * when its version is unchanged; a conflict reloads the latest state and repeats the operation.
 */
export async function withPersistentRepositoryState<TStore, TResult>(
  seed: () => TStore,
  write: boolean,
  operation: () => Promise<TResult>
): Promise<TResult> {
  const client = getSupabaseServerClient();
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const loaded = await loadOrCreate(seed);
    const result = await context.run({ store: loaded.store }, operation);
    if (!write) return result;

    const nextVersion = loaded.version + 1;
    const { data, error } = await client
      .from('repository_state')
      .update({ data: loaded.store, version: nextVersion, updated_at: new Date().toISOString() })
      .eq('id', 'main')
      .eq('version', loaded.version)
      .select('version')
      .maybeSingle();
    if (error) throw new Error(`Could not save repository state (${error.code ?? 'unknown'}).`);
    if (data) return result;
  }
  throw new Error('Repository state changed too often; retry the request.');
}
