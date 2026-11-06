import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

/**
 * Lazily-created Supabase client. Only instantiate when
 * NEXT_PUBLIC_DATA_SOURCE=supabase and valid credentials are present.
 * The repository layer (lib/repository.ts) decides whether to use this
 * or the local mock data layer — components never import this directly.
 */
export const supabase =
  supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
