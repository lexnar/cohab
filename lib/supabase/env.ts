// The project address, cleaned up: Supabase shows it with "/rest/v1/" on some pages, and a
// pasted copy can end in a slash. The app needs just https://xxxx.supabase.co.
export const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/rest\/v1\/?$/, "").replace(/\/+$/, "");
// Supabase now calls the browser key "publishable"; older projects call it "anon". Either works.
export const supabaseKey = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
export const supabaseConfigured = Boolean(supabaseUrl && supabaseKey);
