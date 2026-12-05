import { supabaseConfigured, supabaseKey, supabaseUrl } from "./env";

// Whether Google sign-in is turned on in Supabase (Authentication → Sign In / Providers), so
// the button only shows once it works. Supabase's public settings say which are on. Checked
// each time the sign-in screen loads (only signed-out visitors see it); if the check fails, the button stays hidden and email still works.
export async function googleSignInEnabled(): Promise<boolean> {
  if (!supabaseConfigured) return false;
  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/settings`, { headers: { apikey: supabaseKey }, cache: "no-store" });
    if (!res.ok) return false;
    const settings = (await res.json()) as { external?: { google?: boolean } };
    return settings.external?.google === true;
  } catch {
    return false;
  }
}
