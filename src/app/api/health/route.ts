import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabaseServer';

export const dynamic = 'force-dynamic';

/**
 * Public liveness check: proves the app can query Postgres without exposing rows or configuration.
 * The probe result is reused for 10 seconds, so repeated calls cannot amplify into database load.
 */
const PROBE_TTL_MS = 10 * 1000;
const globalProbe = globalThis as typeof globalThis & { __deliveryflowHealthV1?: { at: number; ok: boolean; latency: number } };

export async function GET() {
  const cached = globalProbe.__deliveryflowHealthV1;
  if (cached && Date.now() - cached.at < PROBE_TTL_MS) return answer(cached.ok, cached.latency);
  const started = Date.now();
  try {
    const { error } = await getSupabaseServerClient().from('repository_state').select('id', { head: true }).limit(1);
    if (error) throw error;
    return answer(true, Date.now() - started, true);
  } catch {
    return answer(false, Date.now() - started, true);
  }
}

function answer(ok: boolean, latency: number, store = false) {
  if (store) globalProbe.__deliveryflowHealthV1 = { at: Date.now(), ok, latency };
  const headers = { 'Cache-Control': 'no-store, max-age=0' };
  if (!ok) return NextResponse.json({ status: 'unavailable', database: 'error' }, { status: 503, headers });
  return NextResponse.json({ status: 'ok', database: 'ok', latency_ms: latency }, { headers });
}
