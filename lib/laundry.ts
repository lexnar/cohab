import type { ChoreState } from "@/lib/home";
import { createClient } from "@/lib/supabase/server";

// The laundry room's quick card: what's running now, and the laundry steps in order
// (load washer → switch to dryer → …), each with when it was last done.
export type LaundryRun = { id: string; label: string; endsAt: string; next: string | null; nextId: string | null };
export type LaundryTask = { id: string; label: string; minutes: number | null; last: string };
export type LaundryCardData = { tasks: LaundryTask[]; running: LaundryRun[] };

export async function loadLaundry(homeId: string, chores: ChoreState[], label: (d: string | null) => string): Promise<LaundryCardData> {
  const supabase = await createClient();
  const [{ data: rows }, { data: cds }] = await Promise.all([
    supabase.from("chores").select("id, name, timer_minutes, timer_label, then_chore_id").eq("home_id", homeId).eq("archived", false),
    supabase.from("countdowns").select("id, label, ends_at, then_chore_id, chores:then_chore_id(name)").eq("home_id", homeId).is("cleared_at", null).order("ends_at"),
  ]);
  type Row = { id: string; name: string; timer_minutes: number | null; timer_label: string | null; then_chore_id: string | null };
  const all = (rows ?? []) as Row[];
  const byId = new Map(all.map((r) => [r.id, r]));
  // Chores that run a countdown, the steps they lead to, and anything named like laundry.
  const pick = new Set<string>();
  for (const r of all) if (r.timer_minutes || (/laundry|washer|dryer|\bwash (the )?clothes|fold/i.test(r.name) && !/dish/i.test(r.name))) pick.add(r.id);
  for (const id of [...pick]) {
    let next = byId.get(id)?.then_chore_id;
    while (next && !pick.has(next)) { pick.add(next); next = byId.get(next)?.then_chore_id; }
  }
  // Put them in order: each chain from its first step.
  const followers = new Set([...pick].map((id) => byId.get(id)?.then_chore_id).filter(Boolean) as string[]);
  const order: string[] = [];
  for (const id of pick) {
    if (followers.has(id)) continue;
    let cur: string | null | undefined = id;
    while (cur && pick.has(cur) && !order.includes(cur)) { order.push(cur); cur = byId.get(cur)?.then_chore_id; }
  }
  for (const id of pick) if (!order.includes(id)) order.push(id);
  const state = new Map(chores.map((c) => [c.id, c]));
  const tasks = order.map((id) => {
    const r = byId.get(id)!;
    const c = state.get(id);
    return { id, label: r.name, minutes: r.timer_minutes, last: c?.lastDone ? `Last done ${label(c.lastDone)}` : "Not done yet" };
  });
  const running = ((cds ?? []) as unknown as { id: string; label: string; ends_at: string; then_chore_id: string | null; chores: { name: string } | null }[])
    .filter((c) => Date.parse(c.ends_at) > Date.now() - 12 * 3600_000)
    .map((c) => ({ id: c.id, label: c.label, endsAt: c.ends_at, next: c.chores?.name ?? null, nextId: c.then_chore_id }));
  return { tasks, running };
}
