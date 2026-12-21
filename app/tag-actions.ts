"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { loadHouse, loadMe } from "@/lib/home";
import { logChore } from "@/lib/log-chore";
import { adminConfigured, createAdmin } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { choreName } from "@/lib/vocab";

async function me() {
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  return { user, home, members, supabase: await createClient() };
}

// Register a blank tag the app just wrote onto a sticker (only after the write worked, so a
// cancelled write leaves nothing behind).
export async function registerBlankTag(id: string): Promise<{ ok: true } | { error: string }> {
  const { user, home, supabase } = await me();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "That tag id isn't valid." };
  const { error } = await supabase.from("tags").insert({ id, home_id: home.id, created_by: user.id });
  if (error && !/duplicate|unique/i.test(error.message)) return { error: "Couldn't save the tag. Run 0017_tags.sql in Supabase first." };
  return { ok: true };
}

export async function forgetTag(id: string) {
  const { home, supabase } = await me();
  await supabase.from("tags").delete().eq("id", id).eq("home_id", home.id);
  revalidatePath("/tags");
}

// "What happens here?" Either a chore you already log, or a verb + a thing (made into a chore
// if there isn't one by that name yet). Then point the tag at it, and log it now if asked.
export async function setupTag(tagId: string, form: FormData) {
  const { user, home, members, supabase } = await me();
  const existing = String(form.get("chore") ?? "");
  let choreId = /^[0-9a-f-]{36}$/i.test(existing) ? existing : "";

  if (!choreId) {
    const verb = String(form.get("verb") ?? "").trim();
    const thingLabel = String(form.get("thing_label") ?? "").trim();
    const [thingKind, thingId] = String(form.get("thing") ?? "").split(":");
    if (!verb) redirect(`/tag/${tagId}/setup?e=verb`);
    const name = choreName(verb, thingLabel);
    const house = await loadHouse(home.id, user.id, members.length);
    const same = house.chores.find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (same) choreId = same.id;
    else {
      const row: Record<string, unknown> = { home_id: home.id, created_by: user.id, name, kind: form.get("mustdo") === "on" ? "obligation" : "chore", every_days: null, level: 2 };
      if (thingKind === "tank") row.tank_id = thingId;
      if (thingKind === "pet") row.pet_id = thingId;
      if (thingKind === "room" || thingKind === "item") row.room_id = String(form.get("thing_room") ?? "") || null;
      const { data, error } = await supabase.from("chores").insert(row).select("id").single();
      if (error || !data) redirect(`/tag/${tagId}/setup?e=save`);
      choreId = data.id;
    }
  }

  const { error } = await supabase.from("tags").update({ chore_id: choreId }).eq("id", tagId).eq("home_id", home.id);
  if (error) redirect(`/tag/${tagId}/setup?e=save`);
  revalidatePath("/", "layout");

  if (form.get("now") === "1") {
    const r = await logChore(supabase, { userId: user.id, homeId: home.id, members, choreId, fromTap: true });
    if (r) redirect(`/done?c=${r.c.id}&d=${r.doneId ?? ""}&o=${r.opened}&back=%2F&tap=1&tag=${tagId}${r.already ? "&already=1" : ""}`);
  }
  redirect(`/tags?set=${tagId}`);
}

// Two chores that turned out to be the same: move everything onto one and retire the other.
// Moves both people's history, so it runs with the server key after checking the home.
export async function mergeChore(fromId: string, form: FormData) {
  const { home, supabase } = await me();
  const intoId = String(form.get("into") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(intoId) || intoId === fromId) redirect(`/chore/${fromId}`);
  const { data: both } = await supabase.from("chores").select("id").eq("home_id", home.id).in("id", [fromId, intoId]);
  if ((both ?? []).length !== 2) redirect(`/chore/${fromId}`);
  if (!adminConfigured) redirect(`/chore/${fromId}?e=merge`);
  const db = createAdmin();
  await db.from("completions").update({ chore_id: intoId }).eq("chore_id", fromId);
  await db.from("tags").update({ chore_id: intoId }).eq("chore_id", fromId);
  await db.from("markers").update({ target: `/chore/${intoId}` }).eq("home_id", home.id).eq("target", `/chore/${fromId}`);
  await db.from("markers").update({ target: `/chore/${intoId}?open` }).eq("home_id", home.id).eq("target", `/chore/${fromId}?open`);
  await db.from("chores").update({ archived: true }).eq("id", fromId);
  revalidatePath("/", "layout");
  redirect(`/chore/${intoId}?merged=1`);
}
