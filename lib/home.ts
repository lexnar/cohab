import { cache } from "react";
import { createClient } from "./supabase/server";
import { currentUser } from "./supabase/user";
import { dayKey, todayKey } from "./time";
import { baseLevel, baseValue, DAY, flagBoost, flagIsLive, isDue, noteQueue, roomHeat, streak, type ChoreLike, type Heat } from "./value";

export type Profile = {
  id: string;
  display_name: string;
  color: string;
  big_text: boolean;
  one_at_a_time: boolean;
  show_heat: boolean;
  show_streak: boolean;
};
export type Home = { id: string; name: string; join_code: string };
export type Floor = { id: string; name: string; position: number; width: number; height: number };
export type Room = { id: string; floor_id: string; number: number | null; name: string; kind: string; x: number; y: number; w: number; h: number };
export type Chore = ChoreLike & { id: string; name: string; room_id: string | null; talk_in_person: boolean };

export type ChoreState = Chore & {
  lastDone: string | null;
  lastBy: string | null;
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
    supabase.from("profiles").select("id, display_name, color, big_text, one_at_a_time, show_heat, show_streak").eq("id", user.id).maybeSingle<Profile>(),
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

export const nameOf = (members: Profile[], id: string | null, meId?: string) => {
  if (!id) return "someone";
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
    supabase.from("chores").select("id, name, room_id, kind, every_days, level, custom_value, settled_level, talk_in_person").eq("home_id", homeId).eq("archived", false).order("created_at"),
    supabase.from("completions").select("id, chore_id, user_id, credits, done_at").eq("home_id", homeId).gte("done_at", since).order("done_at", { ascending: false }),
    supabase.from("ratings").select("chore_id, user_id, level, reason").eq("home_id", homeId),
    supabase.from("flags").select("chore_id, user_id, created_at").eq("home_id", homeId),
  ]);
  const now = Date.now();
  const today = todayKey();
  const liveFlags = (flags ?? []).filter((f) => flagIsLive(f.created_at, now));

  const states: ChoreState[] = ((chores ?? []) as Chore[]).map((c) => {
    const mine = (comps ?? []).filter((x) => x.chore_id === c.id);
    const last = mine[0] ?? null;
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
      lastDone: last?.done_at ?? null,
      lastBy: last?.user_id ?? null,
      due: isDue(c, last?.done_at ?? null, now),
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
