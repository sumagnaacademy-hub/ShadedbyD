import { createClient } from '@supabase/supabase-js'

// Public values (safe in the browser: Row Level Security protects the data).
// Environment variables still take priority if they are set.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://potiqmggjrufuywllody.supabase.co'
const key = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_5O0870zAvk4PKSx5YDrKTg_JD8w1yI-'

export const configured = Boolean(url && key)
export const supabase = configured
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null
