import { createClient } from "@supabase/supabase-js";

// Supabase → Project Settings → API. Safe to expose (like the Firebase config).
export const SUPABASE_URL = "https://mwywuidcbglnfioksaze.supabase.co";
export const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im13eXd1aWRjYmdsbmZpb2tzYXplIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY1MTYzMjMsImV4cCI6MjEwMjA5MjMyM30.HJcuguc9M4T2_54JwxeyE7QuInn3xaJadVyrmZ5xdsU";
export const BUCKET = "models";

export const supabaseConfigured = !SUPABASE_URL.includes("YOUR-PROJECT") && !SUPABASE_ANON_KEY.includes("YOUR-ANON");
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
