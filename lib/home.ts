import { cache } from "react";
import { createClient } from "./supabase/server";
import { currentUser } from "./supabase/user";
import { dayKey, todayKey, TZ } from "./time";
import { baseLevel, baseValue, DAY, flagBoost, flagIsLive, isDue, noteQueue, roomHeat, streak, type ChoreLike, type Heat } from "./value";

export type Profile = {
  id: string;
  display_name: string;
  color: string;
  big_text: boolean;
  mode?: "auto" | "light" | "dark";
  one_at_a_time: boolean;
  show_heat: boolean;
  show_streak: boolean;
};
export type Home = { id: string; name: string; join_code: string };
export type Floor = { id: string; name: string; position: number; width: number; height: number };
export type Room = { id: string; floor_id: string; number: number | null; name: string; kind: string; x: number; y: number; w: number; h: number };
export type ChoreDetails = { amount?: string; where?: string; note?: string; color?: string; icon?: string; kind?: string; task?: string; freq?: string; action?: string; area?: string; exp?: string; finish?: string };
export type Chore = ChoreLike & {
  id: string;
  timer_minutes?: number | null; // starts a countdown when done (the washer, the dryer)
  name: string;
  room_id: string | null;
  talk_in_person: boolean;
  pet_id: string | null;
  tank_id: string | null;
  details: ChoreDetails;
  twice: boolean;
};
export type Pet = { id: string; slug: string; name: string; species: string; born: string | null; notes: string; spot: string; bowl: string; photo: string | null; extra: { siblings?: string[]; colors?: Record<string, number>; sex?: Record<string, string>; relations?: Record<string, string> }; position: number };
export type Tank = { id: string; slug: string; name: string; area: string; gallons: number | null; length_in: number | null; height_in: number | null; shape: string; level: number; stand: string; stock: string[]; notes: string; position: number };
export type Measure = { id: string; pet_id: string | null; dog: string; date: string; kg: number | null; inches: number | null; note: string; orig: string };

export type ChoreState = Chore & {
  lastDone: string | null;
  lastBy: string | null;
  lastByName: string;
  slot: "am" | "pm" | null; // for twice-a-day: the half of the day it's in now
  doneSlots: { am: boolean; pm: boolean };
  due: boolean;
  base: number; // hidden from people; used for credits and heat
  value: number; // base with "bugging me" boost
  flaggedBy: string[];
  farApart: boolean;
  settled: boolean;
  timesToday: number;
  myRating: number | null;
};

export const roomLabel = (r: Pick<Room, "name" | "number">) => r.name || (r.number != null ? `Room ${r.number}` : "Room");

// Who's signed in, their profile and their home (null pieces when not there yet).
export const loadMe = cache(async () => {
  const user = await currentUser();
  if (!user) return { user: null, me: null, home: null, members: [] as Profile[] };
  const supabase = await createClient();
  const [{ data: me }, { data: membership }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle<Profile>(),
    supabase.from("home_members").select("home_id, homes(id, name, join_code)").eq("user_id", user.id).order("joined_at").limit(1).maybeSingle(),
  ]);
  const home = (membership?.homes as unknown as Home | null) ?? null;
  let members: Profile[] = [];
  if (home) {
    const { data: ms } = await supabase.from("home_members").select("user_id, joined_at").eq("home_id", home.id).order("joined_at");
    const ids = (ms ?? []).map((m) => m.user_id);
    const { data: ps } = await supabase.from("profiles").select("id, display_name, color, big_text, one_at_a_time, show_heat, show_streak").in("id", ids);
    members = ids.map((id) => (ps ?? []).find((p) => p.id === id)).filter(Boolean) as Profile[];
  }
  return { user, me, home, members };
});

// Morning until noon, evening after, in the home's time zone.
export function currentSlot(): "am" | "pm" {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(new Date()));
  return h < 12 ? "am" : "pm";
}

export const nameOf = (members: Profile[], id: string | null, meId?: string, fallback?: string) => {
  if (!id) return fallback || "someone";
  if (id === meId) return "you";
  return members.find((m) => m.id === id)?.display_name || "someone";
};

// Everything about the home's chores, worked out once per request.
export const loadHouse = cache(async (homeId: string, meId: string, memberCount: number) => {
  const supabase = await createClient();
  const since = new Date(Date.now() - 120 * DAY).toISOString();
  const [{ data: floors }, { data: rooms }, { data: chores }, { data: comps }, { data: ratings }, { data: flags }] = await Promise.all([
    supabase.from("floors").select("id, name, position, width, height").eq("home_id", homeId).order("position"),
    supabase.from("rooms").select("id, floor_id, number, name, kind, x, y, w, h").eq("home_id", homeId),
    supabase.from("chores").select("id, name, room_id, kind, every_days, level, custom_value, settled_level, talk_in_person, pet_id, tank_id, details, twice, timer_minutes").eq("home_id", homeId).eq("archived", false).order("created_at"),
    supabase.from("completions").select("id, chore_id, user_id, by_name, slot, credits, done_at").eq("home_id", homeId).gte("done_at", since).order("done_at", { ascending: false }),
    supabase.from("ratings").select("chore_id, user_id, level, reason").eq("home_id", homeId),
    supabase.from("flags").select("chore_id, user_id, created_at").eq("home_id", homeId),
  ]);
  const now = Date.now();
  const today = todayKey();
  const liveFlags = (flags ?? []).filter((f) => flagIsLive(f.created_at, now));

  const slot = currentSlot();
  const states: ChoreState[] = ((chores ?? []) as Chore[]).map((c) => {
    const mine = (comps ?? []).filter((x) => x.chore_id === c.id);
    const last = mine[0] ?? null;
    const todays = mine.filter((x) => dayKey(x.done_at) === today);
    const doneSlots = { am: todays.some((x) => x.slot === "am"), pm: todays.some((x) => x.slot === "pm") };
    const rs = (ratings ?? []).filter((r) => r.chore_id === c.id);
    // Ratings from others only arrive once everyone has rated, so this list is complete or just mine.
    const everyone = rs.length >= memberCount;
    const levels = everyone ? rs.map((r) => r.level) : [];
    const b = baseLevel(c, levels, memberCount);
    const base = baseValue(c, levels, memberCount);
    const flaggedBy = c.kind === "chore" ? liveFlags.filter((f) => f.chore_id === c.id).map((f) => f.user_id) : [];
    return {
      ...c,
      settled_level: c.settled_level == null ? null : Number(c.settled_level),
      details: c.details ?? {},
      lastDone: last?.done_at ?? null,
      lastBy: last?.user_id ?? null,
      lastByName: last?.by_name ?? "",
      slot: c.twice ? slot : null,
      doneSlots,
      // Twice a day: due until this half of the day (morning or evening) is done.
      due: c.twice ? !doneSlots[slot] : isDue(c, last?.done_at ?? null, now),
      base,
      value: Math.round(base * flagBoost(flaggedBy.length, memberCount)),
      flaggedBy,
      farApart: b.farApart,
      settled: b.settled,
      timesToday: mine.filter((x) => dayKey(x.done_at) === today).length,
      myRating: rs.find((r) => r.user_id === meId)?.level ?? null,
    };
  });

  // What still matters right now: due or flagged chores, most valuable first.
  const waiting = states.filter((c) => c.kind === "chore" && (c.due || c.flaggedBy.length)).sort((a, b) => b.value - a.value);
  const mustDo = states.filter((c) => c.kind === "obligation" && c.due);

  const scores: Record<string, number> = {};
  for (const r of (rooms ?? []) as Room[]) if (r.kind === "room") scores[r.id] = 0;
  for (const c of waiting) if (c.room_id && c.room_id in scores) scores[c.room_id] += c.value;
  const heat: Record<string, Heat> = roomHeat(scores);

  const doneDays = new Set((comps ?? []).filter((x) => states.find((s) => s.id === x.chore_id)?.kind === "chore").map((x) => dayKey(x.done_at)));
  const weekAgo = new Date(now - 7 * DAY).toISOString();
  const together = (comps ?? []).filter((x) => x.done_at >= weekAgo).reduce((a, x) => a + x.credits, 0);

  return {
    floors: (floors ?? []) as Floor[],
    rooms: (rooms ?? []) as Room[],
    chores: states,
    waiting,
    mustDo,
    heat,
    completions: comps ?? [],
    streak: streak(doneDays, today),
    together,
    flagsLeft: 3 - liveFlags.filter((f) => f.user_id === meId).length,
  };
});

// Notes waiting for me, and which have opened.
export async function loadNotesFor(homeId: string, meId: string) {
  const supabase = await createClient();
  const [{ data: notes }, { data: earned }] = await Promise.all([
    supabase.from("notes").select("id, from_id, to_id, kind, body, image_path, cost, opened_at, created_at").eq("home_id", homeId).order("created_at", { ascending: false }).limit(100),
    supabase.from("completions").select("credits, done_at").eq("home_id", homeId).eq("user_id", meId).gte("done_at", new Date(Date.now() - 180 * DAY).toISOString()),
  ]);
  const all = notes ?? [];
  const received = all.filter((n) => n.to_id === meId);
  const pending = received.filter((n) => !n.opened_at);
  const q = noteQueue(pending, earned ?? []);
  return { all, received, sent: all.filter((n) => n.from_id === meId), pending, ready: q.open, next: q.next };
}

// Credits shown as chores, roughly, since the numbers stay hidden.
export const aboutChores = (credits: number) => {
  const n = Math.max(1, Math.round(credits / 2));
  return n === 1 ? "1 more chore" : `about ${n} more chores`;
};

export async function signedImage(path: string | null) {
  if (!path) return null;
  const supabase = await createClient();
  const { data } = await supabase.storage.from("notes").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

// Pets, tanks and the growth chart.
export const loadPets = cache(async (homeId: string) => {
  const supabase = await createClient();
  const [{ data: pets }, { data: tanks }, { data: measures }] = await Promise.all([
    supabase.from("pets").select("id, slug, name, species, born, notes, spot, bowl, photo, extra, position").eq("home_id", homeId).order("position"),
    supabase.from("tanks").select("id, slug, name, area, gallons, length_in, height_in, shape, level, stand, stock, notes, position").eq("home_id", homeId).order("position"),
    supabase.from("measures").select("id, pet_id, dog, date, kg, inches, note, orig").eq("home_id", homeId).order("date"),
  ]);
  return { pets: (pets ?? []) as Pet[], tanks: (tanks ?? []) as Tank[], measures: (measures ?? []) as Measure[] };
});

// Groups of must-dos for the home screen, so seventeen pet tasks read as a few rows.
export type MustDoGroup = { key: string; label: string; href: string; photo?: string | null; items: ChoreState[] };
export function groupMustDos(items: ChoreState[], pets: Pet[]): MustDoGroup[] {
  const groups = new Map<string, MustDoGroup>();
  const add = (key: string, g: Omit<MustDoGroup, "items">, c: ChoreState) => {
    if (!groups.has(key)) groups.set(key, { ...g, items: [] });
    groups.get(key)!.items.push(c);
  };
  for (const c of items) {
    const pet = pets.find((p) => p.id === c.pet_id);
    if (pet && (pet.species === "Cat" || pet.species === "Group")) add("cats", { key: "cats", label: "The cats", href: "/pets/cats" }, c);
    else if (pet) add(pet.id, { key: pet.id, label: pet.name, href: `/pet/${pet.id}`, photo: pet.photo }, c);
    else if (c.details?.action === "fed") add("tanks", { key: "tanks", label: "Feed the tanks", href: "/tanks" }, c);
    else add(c.id, { key: c.id, label: c.name, href: `/chore/${c.id}` }, c);
  }
  return [...groups.values()];
}

export const choreLabel = (c: Pick<ChoreState, "name" | "twice" | "slot">) => (c.twice && c.slot ? `${c.name} (${c.slot === "am" ? "morning" : "evening"})` : c.name);
