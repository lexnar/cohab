import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "./env";

// Server-only client with the project's secret key. Used for the few things the public
// connection must never do, like making a one-time sign-in for a display.
const secret = (process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
export const adminConfigured = Boolean(supabaseUrl && secret);

export function createAdmin() {
  if (!adminConfigured) throw new Error("SUPABASE_SECRET_KEY is not set");
  return createClient(supabaseUrl, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}
