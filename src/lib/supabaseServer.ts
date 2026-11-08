import 'server-only';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

/** True only when server persistence was explicitly enabled. */
export function usesSupabaseDataSource(): boolean {
  return (process.env['NEXT_PUBLIC_DATA_SOURCE'] ?? '').trim().toLowerCase() === 'supabase';
}

/**
 * Server-only Supabase client. The service-role key bypasses the server-owned tables' RLS and must
 * never be imported by a Client Component or exposed through a NEXT_PUBLIC_ variable.
 */
export function getSupabaseServerClient(): SupabaseClient {
  if (client) return client;
  const url = (process.env['NEXT_PUBLIC_SUPABASE_URL'] ?? '').trim();
  const serviceRoleKey = process.env['SUPABASE_SERVICE_ROLE_KEY'] ?? '';
  if (!url || !serviceRoleKey) {
    throw new Error('Supabase server configuration is missing.');
  }
  client = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}
