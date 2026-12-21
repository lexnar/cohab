import type { SupabaseClient } from "@supabase/supabase-js";
import { loadHouse, loadNotesFor, type ChoreState } from "@/lib/home";
import { earnedCredits } from "@/lib/value";

type Member = { id: string };

export type Logged = { c: ChoreState; doneId: string | null; opened: number; already: boolean; took?: number; timing?: boolean };

// Log one chore as done by this person. Shared by the Done button and by NFC tag taps.
// `fromTap` guards against a tag read twice in a row: a second tap within two minutes
// reuses the first one, and a must-do that's already done for this part of the day isn't
// logged again.
export async function logChore(
  supabase: SupabaseClient,
  opts: { userId: string; homeId: string; members: Member[]; choreId: string; fromTap?: boolean },
): Promise<Logged | null> {
  const { userId, homeId, members, choreId, fromTap } = opts;
  const house = await loadHouse(homeId, userId, members.length);
  const c = house.chores.find((x) => x.id === choreId);
  if (!c) return null;

  if (fromTap) {
    // Tapping the same tag again while its timer runs stops the timer: tap to start, tap to finish.
    const { data: running, error: timingMissing } = await supabase
      .from("completions")
      .select("id, timer_started_at")
      .eq("chore_id", c.id)
      .eq("user_id", userId)
      .not("timer_started_at", "is", null)
      .order("timer_started_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!timingMissing && running?.timer_started_at) {
      const ms = Date.now() - Date.parse(running.timer_started_at);
      if (ms < 60_000) return { c, doneId: running.id, opened: 0, already: false, timing: true };
      const took = Math.max(1, Math.min(1440, Math.round(ms / 6000) / 10));
      await supabase.from("completions").update({ minutes: took, timer_started_at: null, done_at: new Date().toISOString() }).eq("id", running.id);
      return { c, doneId: running.id, opened: 0, already: false, took };
    }
    if (c.kind === "obligation" && !c.due) return { c, doneId: null, opened: 0, already: true };
    const since = new Date(Date.now() - 2 * 60_000).toISOString();
    const { data: recent } = await supabase
      .from("completions")
      .select("id")
      .eq("chore_id", c.id)
      .eq("user_id", userId)
      .gte("done_at", since)
      .limit(1)
      .maybeSingle();
    if (recent) return { c, doneId: recent.id, opened: 0, already: false };
  }

  const credits = earnedCredits({ chore: c, base: c.base, flaggers: c.flaggedBy.length, members: members.length, timesToday: c.timesToday, lastDone: c.lastDone, now: Date.now() });
  const before = await loadNotesFor(homeId, userId);
  const { data: done } = await supabase.from("completions").insert({ home_id: homeId, chore_id: c.id, user_id: userId, credits, slot: c.twice ? c.slot : null }).select("id").single();
  // Done, so nobody needs to be bugged by it anymore.
  await supabase.from("flags").delete().eq("chore_id", c.id);
  const after = await loadNotesFor(homeId, userId);
  const opened = after.ready.filter((id) => !before.ready.includes(id)).length;
  return { c, doneId: done?.id ?? null, opened, already: false };
}
