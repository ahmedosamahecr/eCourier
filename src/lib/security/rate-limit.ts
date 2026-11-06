/**
 * A small in-memory failure counter (the Couriers System locks accounts after repeated failed
 * logins; this is the single-process equivalent for the tracking portal). Resets with the process.
 */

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

  return {
    isBlocked(key: string, now = Date.now()): boolean {
      return (current(key, now)?.count ?? 0) >= maxFailures;
    },
    recordFailure(key: string, now = Date.now()) {
      const entry = current(key, now);
      if (entry) entry.count += 1;
      else entries.set(keyOf(key), { count: 1, windowStart: now });
    },
    reset(key: string) {
      entries.delete(keyOf(key));
    },
  };
}
