import { createClient } from '@supabase/supabase-js';
import { busyFetch } from './busy.js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const configured = Boolean(url && key && !url.includes('YOUR-PROJECT'));
// every request goes through busyFetch, so the corner badge shows loading / saving / signing in
export const supabase = configured ? createClient(url, key, { global: { fetch: busyFetch } }) : null;
