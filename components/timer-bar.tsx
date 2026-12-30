import { forgetTimer, stopTimer } from "@/app/timing-actions";
import { clearCountdown } from "@/app/countdown-actions";
import { completeChore } from "@/app/actions";
import { Countdown } from "./countdown";
import { createClient } from "@/lib/supabase/server";
import { Submit } from "./client";
import { Elapsed } from "./elapsed";

const runningLong = (since: string) => Date.now() - Date.parse(since) > 4 * 3600_000;
const isPast = (iso: string) => Date.parse(iso) <= Date.now();
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });

// A running timer follows you on every screen until it's stopped (here, or by tapping the
// chore's tag again). Quiet, one line, never a nag.
export async function TimerBar({ userId }: { userId: string }) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("completions")
    .select("id, timer_started_at, chores(name)")
    .eq("user_id", userId)
    .not("timer_started_at", "is", null)
    .order("timer_started_at", { ascending: false })
    .limit(3);
  // Countdowns (washer, dryer…) belong to the whole home, so both of you see them.
  const since = hoursAgo(12);
  const { data: cds } = await supabase
    .from("countdowns")
    .select("id, label, ends_at, then_chore_id, chores:then_chore_id(name)")
    .is("cleared_at", null)
    .gte("ends_at", since)
    .order("ends_at");
  const stopwatches = error ? [] : (data ?? []);
  const countdowns = (cds ?? []) as unknown as { id: string; label: string; ends_at: string; then_chore_id: string | null; chores: { name: string } | null }[];
  if (!stopwatches.length && !countdowns.length) return null;
  return (
    <div className="timerbar" role="status">
      {countdowns.map((c) => {
        const over = isPast(c.ends_at);
        return (
          <div key={c.id} className={`timerrow countdown${over ? " over" : ""}`}>
            <span className="pulse" aria-hidden />
            <span className="t">
              {over ? (
                <>
                  <strong>{c.label}</strong> is done{c.chores ? <span className="muted"> · next: {c.chores.name}</span> : null}
                </>
              ) : (
                <>
                  <strong>{c.label}</strong> · <Countdown ends={c.ends_at} /> left <span className="muted small">· done around {clock(c.ends_at)}</span>
                </>
              )}
            </span>
            {over && c.then_chore_id && (
              <form action={completeChore.bind(null, c.then_chore_id, "/")} data-handoff={c.then_chore_id}>
                <Submit className="btn small primary" pendingText="Logging…">
                  {c.chores?.name ?? "Next step"}
                </Submit>
              </form>
            )}
            <form action={clearCountdown.bind(null, c.id)}>
              <Submit className={over && c.then_chore_id ? "link small" : "btn small"} pendingText="…">
                {over ? "Got it" : "Done early"}
              </Submit>
            </form>
          </div>
        );
      })}
      {stopwatches.map((t) => {
        const name = (t.chores as unknown as { name: string } | null)?.name ?? "Timer";
        const old = runningLong(t.timer_started_at!);
        return (
          <div key={t.id} className="timerrow">
            <span className="pulse" aria-hidden />
            <span className="t">
              {old ? "Still timing " : "Timing "}
              <strong>{name}</strong> · <Elapsed since={t.timer_started_at!} />
            </span>
            <form action={stopTimer.bind(null, t.id)}>
              <Submit className="btn small primary" pendingText="Saving…">
                Stop
              </Submit>
            </form>
            {old && (
              <form action={forgetTimer.bind(null, t.id)}>
                <Submit className="link small">Forgot it, drop the time</Submit>
              </form>
            )}
          </div>
        );
      })}
    </div>
  );
}
