"use server";

import { cookies } from "next/headers";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { loadHouse, loadMe, loadNotesFor } from "@/lib/home";
import { logChore } from "@/lib/log-chore";
import { countdownPush } from "@/lib/countdown-push";
import { createClient } from "@/lib/supabase/server";
import { STARTER_CHORES, TEMPLATES } from "@/lib/template";
import { earnedCredits } from "@/lib/value";
import { sendAll, type Payload, type Target } from "@/lib/push";
import { THEME_IDS } from "@/lib/themes";

const refresh = () => revalidatePath("/", "layout");

async function ctx() {
  const { user, home, members, me } = await loadMe();
  if (!user || !home) redirect("/");
  return { supabase: await createClient(), userId: user.id, home, members, me };
}

const str = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max);
const num = (fd: FormData, k: string) => {
  const v = String(fd.get(k) ?? "");
  return v === "" || v === "none" ? null : Number(v);
};

// Setting up ------------------------------------------------------------------------------

// The first name Google (or the email address) gives us, so nobody has to type it.
async function firstNameFromAccount() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const meta = (data.user?.user_metadata ?? {}) as Record<string, string | undefined>;
  const full = meta.given_name || meta.full_name || meta.name || "";
  return full.trim().split(/\s+/)[0]?.slice(0, 40) ?? "";
}

// One tap: the traced floor plan and the usual starter chores. Everything can change later.
export async function createHome(formData: FormData) {
  const { user } = await loadMe();
  if (!user) redirect("/");
  const supabase = await createClient();
  const name = str(formData, "name", 60) || "Our place";
  // If a step fails, go back to the setup screen and say which step and why, so it can be fixed.
  const fail = (step: string, e: { message?: string } | null) => redirect(`/?setup=${encodeURIComponent(`${step}: ${e?.message ?? "no reply"}`)}`);
  const { data: homeId, error } = await supabase.rpc("create_home", { home_name: name });
  if (error || !homeId) fail("Making the home", error);

  const template = TEMPLATES[str(formData, "template")] ?? TEMPLATES.traced;
  // All floors in one go, then all rooms in one go, so setup takes a moment, not ten.
  const { data: floors, error: floorError } = await supabase
    .from("floors")
    .insert(template.floors.map((f, i) => ({ home_id: homeId, name: f.name, position: i, width: f.width, height: f.height })))
    .select("id, position");
  if (floorError) fail("Adding the floor plan", floorError);
  const rooms = template.floors.flatMap((f, i) => {
    const floorId = floors?.find((x) => x.position === i)?.id;
    return floorId ? f.rooms.map((r) => ({ home_id: homeId, floor_id: floorId, number: r.number ?? null, name: r.name ?? "", kind: r.kind ?? "room", x: r.x, y: r.y, w: r.w, h: r.h })) : [];
  });
  if (rooms.length) {
    const { error: roomError } = await supabase.from("rooms").insert(rooms);
    if (roomError) fail("Adding rooms", roomError);
  }
  const picked = formData.getAll("starter").map(String);
  const starters = picked.length ? STARTER_CHORES.filter((c) => picked.includes(c.name)) : STARTER_CHORES.filter((c) => c.on);
  if (starters.length) await supabase.from("chores").insert(starters.map((c) => ({ home_id: homeId, name: c.name, kind: c.kind, every_days: c.every_days, level: c.level, created_by: user.id })));
  const display = str(formData, "display_name", 40) || (await firstNameFromAccount());
  if (display) await supabase.from("profiles").update({ display_name: display }).eq("id", user.id);
  refresh();
  redirect("/");
}

export type JoinState = { error?: string };
export async function joinHome(_prev: JoinState, formData: FormData): Promise<JoinState> {
  const { user } = await loadMe();
  if (!user) return { error: "Sign in first." };
  const supabase = await createClient();
  const display = str(formData, "display_name", 40) || (await firstNameFromAccount());
  if (display) await supabase.from("profiles").update({ display_name: display }).eq("id", user.id);
  const { data } = await supabase.rpc("join_home", { code: str(formData, "code", 12) });
  if (!data) return { error: "That code didn't match a home. Check it with whoever sent it." };
  refresh();
  redirect("/");
}

// Doing chores -----------------------------------------------------------------------------

// Started inside the Android app, which now shows its own live countdown for it.
async function handedOff(choreId: string) {
  return (await cookies()).get("cohab-handoff")?.value === choreId;
}

export async function completeChore(choreId: string, back: string) {
  const { supabase, userId, home, members } = await ctx();
  const r = await logChore(supabase, { userId, homeId: home.id, members, choreId, fromTap: await handedOff(choreId) });
  if (!r) redirect(back);
  refresh();
  if (r.c.kind === "obligation") redirect(back);
  redirect(`/done?c=${r.c.id}&d=${r.doneId ?? ""}&o=${r.opened}&back=${encodeURIComponent(back)}`);
}

// Check off one pet task from a quick card, staying where you are (no page change).
export async function logPetTask(choreId: string) {
  const { supabase, userId, home, members } = await ctx();
  const r = await logChore(supabase, { userId, homeId: home.id, members, choreId, fromTap: await handedOff(choreId) });
  refresh();
  return !!r;
}

// "All done" for a group of must-dos (the cats' dinner, a room of tanks). Must-dos earn 1 each
// and aren't part of the game, so this stays on the same screen.
export async function completeMany(ids: string[], back: string) {
  const { supabase, userId, home, members } = await ctx();
  const house = await loadHouse(home.id, userId, members.length);
  const rows = house.chores
    .filter((c) => ids.includes(c.id) && c.due)
    .map((c) => ({ home_id: home.id, chore_id: c.id, user_id: userId, slot: c.twice ? c.slot : null, credits: earnedCredits({ chore: c, base: c.base, flaggers: c.flaggedBy.length, members: members.length, timesToday: c.timesToday, lastDone: c.lastDone, now: Date.now() }) }));
  if (rows.length) await supabase.from("completions").insert(rows);
  refresh();
  redirect(back);
}

export async function undoCompletion(id: string, back: string) {
  const { supabase } = await ctx();
  // A countdown this started goes with it, so take its notification down too.
  const { data: cds } = await supabase.from("countdowns").select("id").eq("completion_id", id);
  for (const c of cds ?? []) await countdownPush(c.id, "close");
  await supabase.from("completions").delete().eq("id", id);
  refresh();
  redirect(back);
}

export async function toggleFlag(choreId: string) {
  const { supabase, userId, home, members } = await ctx();
  const house = await loadHouse(home.id, userId, members.length);
  const c = house.chores.find((x) => x.id === choreId);
  if (!c || c.kind !== "chore") return;
  if (c.flaggedBy.includes(userId)) {
    await supabase.from("flags").delete().eq("chore_id", choreId).eq("user_id", userId);
  } else if (house.flagsLeft > 0) {
    // Clear an old, faded flag of mine on this chore first, then flag it fresh.
    await supabase.from("flags").delete().eq("chore_id", choreId).eq("user_id", userId);
    await supabase.from("flags").insert({ chore_id: choreId, user_id: userId, home_id: home.id });
  }
  refresh();
}

// Chores and rooms --------------------------------------------------------------------------

function choreFields(formData: FormData) {
  const kind = str(formData, "kind") === "obligation" ? "obligation" : "chore";
  const level = Math.min(4, Math.max(1, Number(formData.get("level") ?? 2) || 2));
  const room = str(formData, "room_id");
  return { name: str(formData, "name", 80), kind, every_days: num(formData, "every_days"), level, room_id: room && room !== "none" ? room : null };
}

export async function addChore(formData: FormData) {
  const { supabase, userId, home } = await ctx();
  const f = choreFields(formData);
  if (!f.name) return;
  await supabase.from("chores").insert({ ...f, home_id: home.id, created_by: userId });
  refresh();
}

export async function updateChore(id: string, formData: FormData) {
  const { supabase } = await ctx();
  const f = choreFields(formData);
  if (!f.name) return;
  const custom = num(formData, "custom_value");
  await supabase.from("chores").update({ ...f, custom_value: custom && custom > 0 ? Math.min(40, custom) : null }).eq("id", id);
  refresh();
  redirect(`/chore/${id}?saved=1`);
}

export async function archiveChore(id: string) {
  const { supabase } = await ctx();
  await supabase.from("chores").update({ archived: true }).eq("id", id);
  refresh();
  redirect("/house");
}

export async function assignRoom(choreId: string, roomId: string) {
  const { supabase } = await ctx();
  await supabase.from("chores").update({ room_id: roomId }).eq("id", choreId);
  refresh();
}

export async function renameRoom(id: string, formData: FormData) {
  const { supabase } = await ctx();
  await supabase.from("rooms").update({ name: str(formData, "name", 40) }).eq("id", id);
  refresh();
}

// Tuning values ---------------------------------------------------------------------------

export async function rateChore(formData: FormData) {
  const { supabase, userId, home } = await ctx();
  const choreId = str(formData, "chore_id");
  const level = Number(formData.get("level"));
  const n = Number(formData.get("n") ?? 0);
  const skip = str(formData, "skip", 4000);
  if (choreId && level >= 1 && level <= 4) {
    await supabase.from("ratings").upsert({ chore_id: choreId, user_id: userId, home_id: home.id, level, reason: str(formData, "reason", 140), updated_at: new Date().toISOString() });
  }
  refresh();
  const back = str(formData, "back");
  if (back) redirect(back);
  redirect(`/tune/rate?n=${n + 1}${skip ? `&skip=${skip}` : ""}`);
}

// Each person's latest proposal. When everyone's match, the chore is settled.
export async function propose(choreId: string, level: number) {
  const { supabase, userId, home, members } = await ctx();
  await supabase.from("proposals").upsert({ chore_id: choreId, user_id: userId, home_id: home.id, level, updated_at: new Date().toISOString() });
  const [{ data: props }, { data: ratings }] = await Promise.all([
    supabase.from("proposals").select("user_id, level").eq("chore_id", choreId),
    supabase.from("ratings").select("user_id, level").eq("chore_id", choreId),
  ]);
  // Someone who hasn't proposed anything yet still stands by their own rating.
  const stance = members.map((m) => Number(props?.find((p) => p.user_id === m.id)?.level ?? ratings?.find((r) => r.user_id === m.id)?.level ?? NaN));
  if (stance.every((s) => s === stance[0] && !Number.isNaN(s))) {
    await supabase.from("chores").update({ settled_level: stance[0], talk_in_person: false }).eq("id", choreId);
  }
  refresh();
}

export async function toggleTalk(choreId: string, on: boolean) {
  const { supabase } = await ctx();
  await supabase.from("chores").update({ talk_in_person: on }).eq("id", choreId);
  refresh();
}

export async function unsettle(choreId: string) {
  const { supabase } = await ctx();
  await supabase.from("chores").update({ settled_level: null }).eq("id", choreId);
  await supabase.from("proposals").delete().eq("chore_id", choreId);
  refresh();
}

export async function addComment(choreId: string, formData: FormData) {
  const { supabase, userId, home } = await ctx();
  const body = str(formData, "body", 500);
  if (body) await supabase.from("chore_comments").insert({ chore_id: choreId, home_id: home.id, user_id: userId, body });
  refresh();
}

// Notes ------------------------------------------------------------------------------------

export type NoteState = { error?: string };
export async function sendNote(_prev: NoteState, formData: FormData): Promise<NoteState> {
  const { supabase, userId, home, members, me } = await ctx();
  const to = str(formData, "to");
  if (!members.some((m) => m.id === to && m.id !== userId)) return { error: "Pick who it's for." };
  const kind = (["text", "drawing", "photo", "coupon"] as const).find((k) => k === str(formData, "kind")) ?? "text";
  const body = str(formData, "body", 1000);
  const cost = Math.min(40, Math.max(0, Number(formData.get("cost") ?? 2) || 0));
  let image_path: string | null = null;
  const file = formData.get("image");
  if ((kind === "drawing" || kind === "photo") && file instanceof File && file.size > 0) {
    if (file.size > 5_500_000) return { error: "That picture is too big. Try a smaller one." };
    const ext = file.type === "image/png" ? "png" : "jpg";
    image_path = `${home.id}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("notes").upload(image_path, file, { contentType: file.type || "image/jpeg" });
    if (error) return { error: "The picture didn't upload. Try again." };
  }
  if (!body && !image_path) return { error: kind === "drawing" ? "Draw something first." : kind === "photo" ? "Pick a photo first." : "Write something first." };
  const { error } = await supabase.from("notes").insert({ home_id: home.id, from_id: userId, to_id: to, kind, body, image_path, cost });
  if (error) return { error: "That didn't send. Try again." };
  // Let them know, without saying what it is: the note itself stays a surprise.
  const from = me?.display_name || "Someone";
  after(() => notify(supabase, [to], "notes", { title: `${from} left you a note`, body: cost > 0 ? "It opens after a chore or two." : "It's ready to open.", url: "/notes", tag: "note" }));
  refresh();
  redirect("/notes?tab=sent&sent=1");
}

export async function openNote(id: string) {
  const { supabase, userId, home } = await ctx();
  const notes = await loadNotesFor(home.id, userId);
  const n = notes.received.find((x) => x.id === id);
  if (n && (notes.ready.includes(id) || n.cost === 0)) {
    await supabase.from("notes").update({ opened_at: new Date().toISOString() }).eq("id", id);
  }
  refresh();
  redirect(`/notes?open=${id}`);
}

export async function unsendNote(id: string) {
  const { supabase } = await ctx();
  await supabase.from("notes").delete().eq("id", id);
  refresh();
}

// Settings and feedback --------------------------------------------------------------------

export async function saveSettings(formData: FormData) {
  const { supabase, userId } = await ctx();
  const color = str(formData, "color");
  await supabase
    .from("profiles")
    .update({
      display_name: str(formData, "display_name", 40),
      color: THEME_IDS.includes(color) ? color : "teal",
      big_text: formData.get("big_text") === "on",
      one_at_a_time: formData.get("one_at_a_time") === "on",
      show_heat: formData.get("show_heat") === "on",
      show_streak: formData.get("show_streak") === "on",
    })
    .eq("id", userId);
  const mode = str(formData, "mode");
  await supabase.from("profiles").update({ mode: ["auto", "light", "dark"].includes(mode) ? mode : "auto" }).eq("id", userId);
  refresh();
  redirect("/settings?saved=1");
}

export async function renameHome(formData: FormData) {
  const { supabase, home } = await ctx();
  const name = str(formData, "name", 60);
  if (name) await supabase.from("homes").update({ name }).eq("id", home.id);
  refresh();
}

export type FeedbackState = { sent?: boolean; error?: string };
export async function sendFeedback(_prev: FeedbackState, formData: FormData): Promise<FeedbackState> {
  const { supabase, userId, home } = await ctx();
  const body = str(formData, "body", 2000);
  if (!body) return { error: "Write a few words first." };
  const { error } = await supabase.from("feedback").insert({ home_id: home.id, user_id: userId, body, page: str(formData, "page", 200) });
  if (error) return { error: "That didn't send. Try again." };
  refresh();
  return { sent: true };
}

export async function markFeedback(id: string, done: boolean) {
  const { supabase } = await ctx();
  await supabase.from("feedback").update({ status: done ? "done" : "open" }).eq("id", id);
  refresh();
}


// Pets and tanks ----------------------------------------------------------------------------

export async function addMeasure(petId: string, formData: FormData) {
  const { supabase, userId, home } = await ctx();
  const dog = str(formData, "dog", 40);
  const date = str(formData, "date", 10) || new Date().toISOString().slice(0, 10);
  const w = Number(formData.get("weight"));
  const unit = str(formData, "unit") === "kg" ? "kg" : "lb";
  const kg = w > 0 ? Math.round((unit === "kg" ? w : w * 0.45359237) * 1000) / 1000 : null;
  const inches = Number(formData.get("inches")) > 0 ? Number(formData.get("inches")) : null;
  const note = str(formData, "note", 140);
  // A note on its own is fine too ("smaller than Ayre"), for when there's no exact number yet.
  if (!dog || (kg == null && inches == null && !note)) return;
  await supabase.from("measures").insert({ home_id: home.id, pet_id: petId, dog, date, kg, inches, note, orig: w > 0 ? `${w} ${unit}` : "", by_id: userId });
  refresh();
}

export async function updatePet(id: string, formData: FormData) {
  const { supabase } = await ctx();
  await supabase.from("pets").update({ notes: str(formData, "notes", 2000), spot: str(formData, "spot", 200), bowl: str(formData, "bowl", 200) }).eq("id", id);
  refresh();
}

export async function updateTank(id: string, formData: FormData) {
  const { supabase } = await ctx();
  const stock = str(formData, "stock", 4000).split("\n").map((x) => x.trim()).filter(Boolean);
  await supabase.from("tanks").update({ stock, notes: str(formData, "notes", 4000) }).eq("id", id);
  refresh();
}

// Floor plan editor ------------------------------------------------------------------------

export type LayoutState = { error?: string };
type LayoutIn = {
  floor: { id: string; name: string; width: number; height: number };
  rooms: { id?: string; number: number | null; name: string; kind: string; x: number; y: number; w: number; h: number }[];
  markers: { id?: string; kind: string; label: string; notes: string; target: string; x: number; y: number }[];
  items?: { id?: string; kind: string; label: string; x: number; y: number; w: number; h: number; link: string; notes: string }[];
};
const ITEM_KINDS = ["furniture", "appliance", "litter", "tank", "bed", "storage", "plant", "other"];
const n = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
const KINDS = ["room", "stairs", "entry", "roof"];
// Saves a whole floor at once: rooms and markers that were added, moved, renamed or removed.
export async function saveFloorLayout(_prev: LayoutState, formData: FormData): Promise<LayoutState> {
  const { supabase, home } = await ctx();
  let L: LayoutIn;
  try {
    L = JSON.parse(String(formData.get("layout") ?? ""));
  } catch {
    return { error: "Couldn't read the layout. Try again." };
  }
  const floorId = L.floor?.id;
  const { data: floor } = await supabase.from("floors").select("id").eq("id", floorId).eq("home_id", home.id).maybeSingle();
  if (!floor) return { error: "That floor isn't in your home." };
  const W = n(L.floor.width, 100, 3000);
  const H = n(L.floor.height, 100, 3000);
  await supabase.from("floors").update({ name: String(L.floor.name || "Floor").slice(0, 40), width: W, height: H }).eq("id", floorId);

  const [{ data: oldRooms }, { data: oldMarkers }] = await Promise.all([
    supabase.from("rooms").select("id").eq("floor_id", floorId),
    supabase.from("markers").select("id").eq("floor_id", floorId),
  ]);
  const room = (r: LayoutIn["rooms"][number]) => ({
    home_id: home.id,
    floor_id: floorId,
    number: r.number ?? null,
    name: String(r.name ?? "").slice(0, 40),
    kind: KINDS.includes(r.kind) ? r.kind : "room",
    x: n(r.x, 0, W),
    y: n(r.y, 0, H),
    w: n(r.w, 10, W),
    h: n(r.h, 10, H),
  });
  const keepRooms = new Set(L.rooms.filter((r) => r.id).map((r) => r.id));
  const goneRooms = (oldRooms ?? []).filter((r) => !keepRooms.has(r.id)).map((r) => r.id);
  if (goneRooms.length) await supabase.from("rooms").delete().in("id", goneRooms);
  for (const r of L.rooms.filter((r) => r.id && keepRooms.has(r.id))) await supabase.from("rooms").update(room(r)).eq("id", r.id!).eq("floor_id", floorId);
  const newRooms = L.rooms.filter((r) => !r.id).map(room);
  if (newRooms.length) await supabase.from("rooms").insert(newRooms);

  const marker = (m: LayoutIn["markers"][number]) => ({
    home_id: home.id,
    floor_id: floorId,
    kind: String(m.kind || "other").slice(0, 20),
    label: String(m.label ?? "").slice(0, 60),
    notes: String(m.notes ?? "").slice(0, 1000),
    target: /^\/[^\s]*$/.test(String(m.target ?? "")) ? String(m.target) : "",
    x: n(m.x, 0, W),
    y: n(m.y, 0, H),
  });
  const keepMarkers = new Set(L.markers.filter((m) => m.id).map((m) => m.id));
  const goneMarkers = (oldMarkers ?? []).filter((m) => !keepMarkers.has(m.id)).map((m) => m.id);
  if (goneMarkers.length) await supabase.from("markers").delete().in("id", goneMarkers);
  for (const m of L.markers.filter((m) => m.id && keepMarkers.has(m.id))) await supabase.from("markers").update(marker(m)).eq("id", m.id!).eq("floor_id", floorId);
  const newMarkers = L.markers.filter((m) => !m.id).map(marker);
  if (newMarkers.length) await supabase.from("markers").insert(newMarkers);

  // Furniture: same idea. (Skipped quietly until 0012 has been run.)
  const items = L.items ?? [];
  const { data: oldItems, error: itemsMissing } = await supabase.from("furniture").select("id").eq("floor_id", floorId);
  if (!itemsMissing) {
    const item = (f: NonNullable<LayoutIn["items"]>[number]) => ({
      home_id: home.id,
      floor_id: floorId,
      kind: ITEM_KINDS.includes(f.kind) ? f.kind : "other",
      label: String(f.label ?? "").slice(0, 60),
      x: n(f.x, -500, W + 500),
      y: n(f.y, -500, H + 500),
      w: n(f.w, 2, 3000),
      h: n(f.h, 2, 3000),
      link: /^\/[^\s]*$/.test(String(f.link ?? "")) ? String(f.link).slice(0, 200) : "",
      notes: String(f.notes ?? "").slice(0, 500),
    });
    const keepItems = new Set(items.filter((f) => f.id).map((f) => f.id));
    const goneItems = (oldItems ?? []).filter((f) => !keepItems.has(f.id)).map((f) => f.id);
    if (goneItems.length) await supabase.from("furniture").delete().in("id", goneItems);
    for (const f of items.filter((f) => f.id && keepItems.has(f.id))) await supabase.from("furniture").update(item(f)).eq("id", f.id!).eq("floor_id", floorId);
    const newItems = items.filter((f) => !f.id).map(item);
    if (newItems.length) await supabase.from("furniture").insert(newItems);
  } else if (items.some((f) => !f.id)) {
    return { error: "Rooms and markers saved. Furniture needs one more database step first (0012_furniture.sql)." };
  }

  refresh();
  const back = String(formData.get("back") ?? "");
  // Back to the editor if there are new NFC tags, so their addresses show up.
  if (newMarkers.some((m) => m.kind === "nfc")) redirect(`/house/edit?floor=${floorId}&saved=1`);
  redirect(/^\/[^\s]*$/.test(back) ? `${back}${back.includes("?") ? "&" : "?"}saved=1` : "/house");
}

export async function addFloor(formData: FormData) {
  const { supabase, home } = await ctx();
  const name = str(formData, "name", 40) || "New floor";
  const { count } = await supabase.from("floors").select("id", { count: "exact", head: true }).eq("home_id", home.id);
  const { data } = await supabase.from("floors").insert({ home_id: home.id, name, position: count ?? 0, width: 350, height: 300 }).select("id").single();
  refresh();
  redirect(data ? `/house/edit?floor=${data.id}` : "/house");
}

// Notifications -----------------------------------------------------------------------------

type Db = Awaited<ReturnType<typeof createClient>>;
async function notify(supabase: Db, users: string[], kind: "notes" | "test", payload: Payload) {
  const { data } = await supabase.rpc("push_targets", { p_users: users, p_kind: kind });
  const { sent, gone } = await sendAll(((data ?? []) as Target[]).map((target) => ({ target, payload })));
  for (const e of new Set(gone)) await supabase.rpc("push_forget", { p_endpoint: e });
  return sent;
}

export async function savePushSubscription(sub: { endpoint: string; keys?: { p256dh?: string; auth?: string } }, device: string) {
  const { supabase, userId } = await ctx();
  if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) return { ok: false };
  // The same device signing in as someone else takes the subscription over.
  await supabase.rpc("push_forget", { p_endpoint: sub.endpoint });
  const { error } = await supabase.from("push_subscriptions").insert({ user_id: userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, device: device.slice(0, 80) });
  return { ok: !error };
}

export async function removePushSubscription(endpoint: string) {
  const { supabase } = await ctx();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  return { ok: true };
}

export async function sendTestPush() {
  const { supabase, userId } = await ctx();
  const sent = await notify(supabase, [userId], "test", { title: "Hi from CoHab", body: "Notifications work on this device.", url: "/settings", tag: "test" });
  return { sent };
}

export async function saveNotifyPrefs(formData: FormData) {
  const { supabase, userId } = await ctx();
  const hour = (k: string, d: number, lo: number, hi: number) => {
    const n = Number(formData.get(k));
    return Number.isInteger(n) && n >= lo && n <= hi ? n : d;
  };
  await supabase.from("notify_prefs").upsert({
    user_id: userId,
    must_dos: formData.get("must_dos") === "on",
    notes: formData.get("notes") === "on",
    bills: formData.get("bills") === "on",
    catch_up: formData.get("catch_up") === "on",
    catch_up_hour: hour("catch_up_hour", 21, 17, 23),
    am_hour: hour("am_hour", 9, 5, 11),
    pm_hour: hour("pm_hour", 19, 13, 23),
    quiet_start: hour("quiet_start", 22, 0, 23),
    quiet_end: hour("quiet_end", 8, 0, 23),
  });
  refresh();
  redirect("/settings?saved=1#notify");
}

// Bills ------------------------------------------------------------------------------------

const CADENCE_VALUES = ["weekly", "biweekly", "monthly", "every2months", "quarterly", "twiceyearly", "yearly", "once"];

function billFromForm(fd: FormData, memberIds: string[]) {
  const amountText = str(fd, "amount", 20).replace(/[$,\s]/g, "");
  const amount = amountText === "" ? null : Math.max(0, Math.round(Number(amountText) * 100) / 100);
  const cadence = CADENCE_VALUES.includes(str(fd, "cadence")) ? str(fd, "cadence") : "monthly";
  const due = str(fd, "next_due", 10);
  const payer = str(fd, "payer");
  const split: Record<string, number> = {};
  if (str(fd, "split_mode") === "custom") {
    for (const id of memberIds) {
      const p = Number(str(fd, `split_${id}`, 6));
      if (p > 0) split[id] = Math.min(100, p);
    }
  }
  const link = str(fd, "link", 300);
  return {
    name: str(fd, "name", 60) || "Bill",
    amount: amount != null && Number.isFinite(amount) ? amount : null,
    varies: fd.get("varies") === "on",
    cadence,
    next_due: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null,
    autopay: fd.get("autopay") === "on",
    pocket: str(fd, "pocket", 60),
    category: str(fd, "category", 40),
    payer: memberIds.includes(payer) ? payer : null,
    split,
    link: /^https?:\/\//i.test(link) || link === "" ? link : `https://${link}`,
    notes: str(fd, "notes", 1000),
    remind_days: Math.min(14, Math.max(0, Number(str(fd, "remind_days")) || 0)),
  };
}

// Deadline fields are saved separately so bills still save if 0010 hasn't been run yet.
function deadlineFromForm(fd: FormData) {
  const d = str(fd, "deadline", 10);
  return { deadline: /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null, deadline_note: str(fd, "deadline_note", 120), deadline_if_behind: fd.get("deadline_if_behind") === "on" };
}

export async function addBill(formData: FormData) {
  const { supabase, userId, home, members } = await ctx();
  const row = billFromForm(formData, members.map((m) => m.id));
  if (!row.next_due) redirect("/bills/new?missing=1");
  const { data: made } = await supabase.from("bills").insert({ ...row, home_id: home.id, created_by: userId }).select("id").single();
  if (made) await supabase.from("bills").update(deadlineFromForm(formData)).eq("id", made.id);
  refresh();
  redirect(formData.get("another") ? "/bills/new?added=1" : "/bills");
}

export async function updateBill(id: string, formData: FormData) {
  const { supabase, members } = await ctx();
  await supabase.from("bills").update(billFromForm(formData, members.map((m) => m.id))).eq("id", id);
  await supabase.from("bills").update(deadlineFromForm(formData)).eq("id", id);
  refresh();
  redirect(`/bill/${id}?saved=1`);
}

export async function archiveBill(id: string, archived: boolean) {
  const { supabase } = await ctx();
  await supabase.from("bills").update({ archived }).eq("id", id);
  refresh();
  redirect(archived ? "/bills" : `/bill/${id}`);
}

// Paid: log it against the date it was due, and move the bill to its next date.
export async function payBill(id: string, back: string, formData?: FormData) {
  const { supabase, userId, home } = await ctx();
  const { data: b } = await supabase.from("bills").select("id, amount, cadence, next_due").eq("id", id).maybeSingle();
  if (!b?.next_due) redirect(back);
  const amountText = formData ? str(formData, "amount", 20).replace(/[$,\s]/g, "") : "";
  const amount = amountText !== "" && Number.isFinite(Number(amountText)) ? Number(amountText) : b.amount;
  // "Scheduled" payments go out on a later day; "paid" ones can be dated back.
  const when = formData ? str(formData, "when", 10) : "";
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const paidOn = /^\d{4}-\d{2}-\d{2}$/.test(when) ? when : today;
  const scheduled = formData?.get("kind") === "scheduled" || paidOn > today;
  const row: Record<string, unknown> = { home_id: home.id, bill_id: id, due: b.next_due, amount, paid_by: userId, paid_on: paidOn, note: formData ? str(formData, "note", 300) : "" };
  let { error } = await supabase.from("bill_payments").insert(scheduled ? { ...row, scheduled: true } : row);
  if (error && scheduled) ({ error } = await supabase.from("bill_payments").insert(row)); // before 0010 ran
  if (!error) {
    const { data: next } = await supabase.rpc("next_bill_date", { d: b.next_due, cadence: b.cadence });
    await supabase.from("bills").update({ next_due: next ?? null, archived: next == null }).eq("id", id);
  }
  refresh();
  redirect(back);
}

// Undo a payment: the bill goes back to that due date.
export async function undoPayment(paymentId: string, back: string) {
  const { supabase } = await ctx();
  const { data: p } = await supabase.from("bill_payments").select("id, bill_id, due").eq("id", paymentId).maybeSingle();
  if (p) {
    await supabase.from("bill_payments").delete().eq("id", p.id);
    await supabase.from("bills").update({ next_due: p.due, archived: false }).eq("id", p.bill_id);
  }
  refresh();
  redirect(back);
}

export async function saveMoneyPrefs(formData: FormData) {
  const { supabase, home, members } = await ctx();
  const paydays: Record<string, string> = {};
  for (const m of members) {
    const v = str(formData, `payday_${m.id}`);
    if (["weekly", "biweekly", "semimonthly", "monthly"].includes(v)) paydays[m.id] = v;
  }
  const cushion = Math.min(50, Math.max(0, Number(str(formData, "cushion")) || 0));
  await supabase.from("money_prefs").upsert({ home_id: home.id, paydays, cushion });
  refresh();
  redirect("/bills/plan?saved=1");
}

// Catching up: things that got done earlier but nobody tapped. Morning/evening is picked by
// hand, so morning meds logged at night still count as the morning dose.
export async function catchUp(formData: FormData) {
  const { supabase, userId, home, members } = await ctx();
  const house = await loadHouse(home.id, userId, members.length);
  const rows: { home_id: string; chore_id: string; user_id: string; slot: string | null; credits: number }[] = [];
  for (const pick of formData.getAll("done").map(String)) {
    const [id, slot] = pick.split(":");
    const c = house.chores.find((x) => x.id === id);
    if (!c) continue;
    if (c.twice && ((slot !== "am" && slot !== "pm") || c.doneSlots[slot])) continue;
    const before = rows.filter((r) => r.chore_id === id).length;
    rows.push({ home_id: home.id, chore_id: c.id, user_id: userId, slot: c.twice ? slot : null, credits: earnedCredits({ chore: c, base: c.base, flaggers: c.flaggedBy.length, members: members.length, timesToday: c.timesToday + before, lastDone: before ? new Date().toISOString() : c.lastDone, now: Date.now() }) });
  }
  if (rows.length) await supabase.from("completions").insert(rows);
  refresh();
  redirect(`/catchup?done=${rows.length}`);
}
