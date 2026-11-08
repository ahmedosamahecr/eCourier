import { createHmac } from 'node:crypto';
import { getSupabaseServerClient, usesSupabaseDataSource } from '../supabaseServer.ts';

/** Shared failure counters in Supabase; process-local counters remain for mock development/tests. */
interface Entry {
  count: number;
  windowStart: number;
}

const globalLimits = globalThis as typeof globalThis & { __deliveryflowLimitsV1?: Map<string, Entry> };
const entries: Map<string, Entry> = (globalLimits.__deliveryflowLimitsV1 ??= new Map());

export function createFailureLimiter(name: string, maxFailures: number, windowMs: number) {
  const keyOf = (key: string) => `${name}:${key}`;

  function current(key: string, now: number): Entry | null {
    const entry = entries.get(keyOf(key));
    if (!entry) return null;
    if (now - entry.windowStart > windowMs) {
      entries.delete(keyOf(key));
      return null;
    }
    return entry;
  }

  async function remote(action: 'check' | 'failure' | 'reset', key: string, now: number): Promise<number> {
    const secret = process.env['APP_SECRET'] ?? '';
    if (secret.length < 32) throw new Error('APP_SECRET is required for shared rate limits.');
    const digest = createHmac('sha256', secret).update(`${name}\u0000${key}`, 'utf8').digest('hex');
    const { data, error } = await getSupabaseServerClient().rpc('rate_limit_apply', {
      p_scope: name,
      p_key_hash: digest,
      p_window_ms: windowMs,
      p_action: action,
      p_now: new Date(now).toISOString(),
    });
    if (error) throw new Error(`Shared rate limit failed (${error.code ?? 'unknown'}).`);
    return Number(data ?? 0);
  }

  return {
    async isBlocked(key: string, now = Date.now()): Promise<boolean> {
      if (usesSupabaseDataSource()) return (await remote('check', key, now)) >= maxFailures;
      return (current(key, now)?.count ?? 0) >= maxFailures;
    },
    async recordFailure(key: string, now = Date.now()): Promise<void> {
      if (usesSupabaseDataSource()) {
        await remote('failure', key, now);
        return;
      }
      const entry = current(key, now);
      if (entry) entry.count += 1;
      else entries.set(keyOf(key), { count: 1, windowStart: now });
    },
    async reset(key: string): Promise<void> {
      if (usesSupabaseDataSource()) {
        await remote('reset', key, Date.now());
        return;
      }
      entries.delete(keyOf(key));
    },
  };
}
