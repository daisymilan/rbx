import { createClient, SupabaseClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error('[Supabase] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
  process.exit(1);
}

// Service role key bypasses RLS — only use server-side, never expose to clients
export const supabase: SupabaseClient = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export async function testConnection(): Promise<void> {
  const { error } = await supabase.from('players').select('id').limit(1);
  if (error && error.code !== 'PGRST116') {
    // PGRST116 = empty table, which is fine
    throw new Error(`Supabase connection failed: ${error.message}`);
  }
  console.log('[DB] Connected to Supabase');
}
