import { createBrowserClient } from "@supabase/ssr";
import { supabaseKey, supabaseUrl } from "./env";

// For the browser: used only for live updates (new messages). Everything else goes
// through server actions.
export const createClient = () => createBrowserClient(supabaseUrl, supabaseKey);
