"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { loadMe } from "@/lib/home";
import { createClient } from "@/lib/supabase/server";
import { ORIGINS, STATUSES, type Status } from "@/lib/signs";

async function ctx() {
  const { user, home } = await loadMe();
  if (!user || !home) redirect("/");
  return { supabase: await createClient(), userId: user.id, home };
}

const str = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max);

// Fields shared by adding and editing. Photos and clips upload straight from the browser to
// storage (clips are too big for a server action); the form only carries the path.
function fields(fd: FormData, homeId: string) {
  const origin = ORIGINS.find((o) => o.id === str(fd, "origin"))?.id ?? "asl";
  const pet = str(fd, "pet");
  const ref = str(fd, "ref_url", 300);
  const media = str(fd, "media_path", 200);
  const mediaKind = str(fd, "media_kind");
  return {
    meaning: str(fd, "meaning", 60),
    kind: str(fd, "kind") === "cue" ? "cue" : "sign",
    origin,
    asl_word: str(fd, "asl_word", 40).toUpperCase(),
    how: str(fd, "how", 600),
    pet_id: pet && pet !== "ours" ? pet : null,
    ref_url: /^https?:\/\//i.test(ref) ? ref : "",
    media: media.startsWith(`${homeId}/`) ? { media_path: media, media_kind: mediaKind === "clip" ? "clip" : "photo" } : null,
    clearMedia: fd.get("clear_media") === "on",
  };
}

const listFor = (petId: string | null) => `/signs?who=${petId ?? "ours"}`;

export async function addSign(formData: FormData) {
  const { supabase, userId, home } = await ctx();
  const f = fields(formData, home.id);
  if (!f.meaning) redirect(`/signs/new?who=${f.pet_id ?? "ours"}&error=meaning`);
  const { count } = await supabase.from("signs").select("id", { count: "exact", head: true }).eq("home_id", home.id);
  const { data } = await supabase
    .from("signs")
    .insert({
      home_id: home.id,
      pet_id: f.pet_id,
      kind: f.kind,
      meaning: f.meaning,
      origin: f.origin,
      asl_word: f.asl_word,
      how: f.how,
      ref_url: f.ref_url,
      ...(f.media ?? {}),
      position: count ?? 0,
      created_by: userId,
    })
    .select("id")
    .single();
  revalidatePath("/", "layout");
  redirect(data ? `/sign/${data.id}?added=1` : listFor(f.pet_id));
}

export async function updateSign(id: string, formData: FormData) {
  const { supabase, home } = await ctx();
  const f = fields(formData, home.id);
  const { data: old } = await supabase.from("signs").select("media_path").eq("id", id).single();
  const media = f.media ?? (f.clearMedia ? { media_path: null, media_kind: null } : {});
  await supabase
    .from("signs")
    .update({
      pet_id: f.pet_id,
      kind: f.kind,
      ...(f.meaning ? { meaning: f.meaning } : {}),
      origin: f.origin,
      asl_word: f.asl_word,
      how: f.how,
      ref_url: f.ref_url,
      ...media,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  // The old photo or clip goes once it's replaced or removed.
  if (old?.media_path && "media_path" in media && media.media_path !== old.media_path) {
    await supabase.storage.from("signs").remove([old.media_path]);
  }
  revalidatePath("/", "layout");
  redirect(`/sign/${id}?saved=1`);
}

export async function setSignStatus(id: string, status: Status | null) {
  const { supabase } = await ctx();
  const ok = status === null || STATUSES.some((s) => s.id === status);
  if (ok) await supabase.from("signs").update({ status, updated_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/", "layout");
}

export async function removeSign(id: string) {
  const { supabase } = await ctx();
  const { data } = await supabase.from("signs").select("pet_id, media_path").eq("id", id).single();
  await supabase.from("signs").delete().eq("id", id);
  if (data?.media_path) await supabase.storage.from("signs").remove([data.media_path]);
  revalidatePath("/", "layout");
  redirect(listFor(data?.pet_id ?? null));
}
