import { cache } from "react";
import { createClient } from "./server";

// The signed-in user for this request. getClaims() checks the sign-in token's signature on
// the server, so it usually needs no round trip to Supabase (getUser() always made one), and
// cache() means the page and the header share a single check per page load.
export const currentUser = cache(async (): Promise<{ id: string } | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  return !error && typeof sub === "string" ? { id: sub } : null;
});
