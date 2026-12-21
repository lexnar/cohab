"use server";

import { revalidatePath } from "next/cache";
import { loadMe } from "@/lib/home";
import { createClient } from "@/lib/supabase/server";

async function me() {
  const { user, home } = await loadMe();
  if (!user || !home) throw new Error("Sign in first");
  return { user, home, supabase: await createClient() };
}

const done = () => {
  revalidatePath("/board", "layout");
  revalidatePath("/");
};

// Autosave: the drawing as it is now becomes what's on the board.
export async function saveBoard(form: FormData): Promise<{ updated_at?: string; error?: string }> {
  const { user, home, supabase } = await me();
  const file = form.get("image");
  if (!(file instanceof File) || !file.size) return { error: "Nothing to save." };
  if (file.size > 6_000_000) return { error: "That's too big to save." };
  const path = `${home.id}/board/${crypto.randomUUID()}.png`;
  const { error: up } = await supabase.storage.from("notes").upload(path, file, { contentType: "image/png" });
  if (up) return { error: "The board didn't save. It'll try again." };
  const now = new Date().toISOString();
  const { data: cur } = await supabase.from("boards").select("id").eq("home_id", home.id).eq("state", "up").maybeSingle();
  const { error } = cur
    ? await supabase.from("boards").update({ image_path: path, by_id: user.id, updated_at: now }).eq("id", cur.id)
    : await supabase.from("boards").insert({ home_id: home.id, image_path: path, by_id: user.id, state: "up", updated_at: now });
  if (error) return { error: "The board didn't save. Run 0019_board.sql in Supabase first." };
  revalidatePath("/");
  return { updated_at: new Date(now).toISOString() };
}

// Keep a copy for good; the board stays up.
export async function saveBoardCopy(): Promise<{ ok?: boolean; error?: string }> {
  const { user, home, supabase } = await me();
  const { data: cur } = await supabase.from("boards").select("image_path").eq("home_id", home.id).eq("state", "up").maybeSingle();
  if (!cur?.image_path) return { error: "The board is empty." };
  await supabase.from("boards").insert({ home_id: home.id, image_path: cur.image_path, by_id: user.id, state: "saved" });
  done();
  return { ok: true };
}

// Wipe the board. What was on it is kept (under Saved boards) for 30 days, in case.
export async function clearBoard(): Promise<{ ok?: boolean }> {
  const { home, supabase } = await me();
  await supabase.from("boards").update({ state: "cleared", updated_at: new Date().toISOString() }).eq("home_id", home.id).eq("state", "up");
  done();
  return { ok: true };
}

// Put a saved or cleared board back up (what's up now is kept as cleared).
export async function restoreBoard(id: string) {
  const { user, home, supabase } = await me();
  const { data: row } = await supabase.from("boards").select("image_path").eq("id", id).eq("home_id", home.id).maybeSingle();
  if (!row?.image_path) return;
  await supabase.from("boards").update({ state: "cleared", updated_at: new Date().toISOString() }).eq("home_id", home.id).eq("state", "up");
  await supabase.from("boards").insert({ home_id: home.id, image_path: row.image_path, by_id: user.id, state: "up" });
  done();
}

export async function keepBoard(id: string) {
  const { home, supabase } = await me();
  await supabase.from("boards").update({ state: "saved" }).eq("id", id).eq("home_id", home.id).eq("state", "cleared");
  done();
}

export async function forgetBoard(id: string) {
  const { home, supabase } = await me();
  await supabase.from("boards").delete().eq("id", id).eq("home_id", home.id).neq("state", "up");
  done();
}
