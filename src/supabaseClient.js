import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
const provider = (import.meta.env.VITE_DATA_PROVIDER || '').trim().toLowerCase();

// Penanda apakah aplikasi berjalan menggunakan backend Supabase atau fallback GAS
export const isSupabaseEnabled =
  provider === 'supabase' && Boolean(supabaseUrl) && Boolean(supabaseAnonKey);

// Instance client Supabase dengan persistensi sesi & auto-refresh token
export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : null;
