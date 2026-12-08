import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.95.3/+esm';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

export async function ensureGalleySession() {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError) {
    return { session: null, error: sessionError };
  }

  if (session?.user) {
    return { session, error: null };
  }

  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) {
    return { session: null, error };
  }

  return { session: data.session, error: null };
}
