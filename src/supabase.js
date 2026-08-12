import { createClient } from "@supabase/supabase-js";

// Supabase → Project Settings → API.  These two are SAFE to expose (like the Firebase config).
// Paste your values here, then redeploy.
export const SUPABASE_URL = "https://YOUR-PROJECT.supabase.co";
export const SUPABASE_ANON_KEY = "YOUR-ANON-PUBLIC-KEY";
export const BUCKET = "models";

export const supabaseConfigured = !SUPABASE_URL.includes("YOUR-PROJECT") && !SUPABASE_ANON_KEY.includes("YOUR-ANON");
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
