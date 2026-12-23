import { sendAll } from "@/lib/push";
import { adminConfigured, createAdmin } from "@/lib/supabase/admin";
import { TZ } from "@/lib/time";

const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });

// Keeps a quiet "Washer · done around 12:40" notification on both phones while a countdown
// runs (replaced by "Washer is done" when it runs out), and takes it away when it's cleared.
// If the person started it with a tag on the CoHab app, their phone shows the app's own live
// countdown instead, so this one skips that phone.
export async function countdownPush(countdownId: string, kind: "start" | "close", opts: { fromTap?: boolean } = {}) {
  if (!adminConfigured) return;
  try {
    const db = createAdmin();
    const { data: c } = await db.from("countdowns").select("id, home_id, label, ends_at, started_by, then_chore_id").eq("id", countdownId).maybeSingle();
    if (!c) return;
    const { data: members } = await db.from("home_members").select("user_id").eq("home_id", c.home_id);
    const ids = (members ?? []).map((m) => m.user_id);
    if (!ids.length) return;
    const [{ data: subs }, { data: prefs }, { data: next }] = await Promise.all([
      db.from("push_subscriptions").select("user_id, endpoint, p256dh, auth, device").in("user_id", ids),
      db.from("notify_prefs").select("user_id, timers").in("user_id", ids),
      c.then_chore_id ? db.from("chores").select("name").eq("id", c.then_chore_id).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    const off = new Set((prefs ?? []).filter((p) => p.timers === false).map((p) => p.user_id));
    const targets = (subs ?? []).filter((s) => !off.has(s.user_id) && !(kind === "start" && opts.fromTap && s.user_id === c.started_by && /\(app\)/.test(s.device ?? "")));
    const tag = `timer-${c.id}`;
    const payload =
      kind === "close"
        ? { title: "", body: "", tag, close: true }
        : { title: `${c.label} · done around ${clock(c.ends_at)}`, body: next?.name ? `Then: ${next.name}` : "Running", tag, url: "/", silent: true, sticky: true };
    await sendAll(targets.map((s) => ({ target: s, payload })));
  } catch (e) {
    console.error("countdown push failed:", (e as Error).message);
  }
}
