import { createClient } from "@/lib/supabase/server";

export type BoardRow = { id: string; image_path: string | null; by_id: string | null; state: string; updated_at: string; created_at: string };

// What's on the board now, with a short-lived link to the picture.
export async function currentBoard(homeId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("boards").select("id, image_path, by_id, state, updated_at, created_at").eq("home_id", homeId).eq("state", "up").maybeSingle<BoardRow>();
  if (error) return { ready: false as const, board: null, url: null };
  if (!data?.image_path) return { ready: true as const, board: data ?? null, url: null };
  const { data: s } = await supabase.storage.from("notes").createSignedUrl(data.image_path, 3600);
  return { ready: true as const, board: data, url: s?.signedUrl ?? null };
}

export async function boardHistory(homeId: string) {
  const supabase = await createClient();
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { data } = await supabase
    .from("boards")
    .select("id, image_path, by_id, state, updated_at, created_at")
    .eq("home_id", homeId)
    .or(`state.eq.saved,and(state.eq.cleared,updated_at.gte.${since})`)
    .not("image_path", "is", null)
    .order("updated_at", { ascending: false })
    .limit(60);
  const rows = (data ?? []) as BoardRow[];
  const paths = rows.map((r) => r.image_path!).filter(Boolean);
  const { data: signed } = paths.length ? await supabase.storage.from("notes").createSignedUrls(paths, 3600) : { data: [] };
  const url = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  return rows.map((r) => ({ ...r, url: url.get(r.image_path!) ?? null }));
}
