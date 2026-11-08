import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabaseServer';

export const dynamic = 'force-dynamic';

/** Public liveness check: proves the app can query Postgres without exposing rows or configuration. */
export async function GET() {
  const started = Date.now();
  try {
    const { error } = await getSupabaseServerClient().from('repository_state').select('id', { head: true }).limit(1);
    if (error) throw error;
    return NextResponse.json(
      { status: 'ok', database: 'ok', latency_ms: Date.now() - started },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch {
    return NextResponse.json(
      { status: 'unavailable', database: 'error' },
      { status: 503, headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  }
}
