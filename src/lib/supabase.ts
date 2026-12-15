import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { supabaseEnv } from './env';

export type Client = SupabaseClient<Database>;
let client: Promise<Client> | null = null;

/** Loads supabase-js on first use only. Every permission is enforced by the database, never here. */
export function getSupabase(): Promise<Client> {
  if (!supabaseEnv) return Promise.reject(new Error('supabase-not-configured'));
  if (client) return client;
  const { url, key } = supabaseEnv;
  client = import('@supabase/supabase-js').then(({ createClient }) =>
    // Implicit flow: an invitation or recovery link must also work when opened on another device.
    createClient<Database>(url, key, { auth: { flowType: 'implicit', storageKey: 'mca-wedding-auth' } }),
  );
  client.catch(() => {
    client = null; // a failed download must not block the next attempt
  });
  return client;
}
