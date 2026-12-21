import { forgetTimer, stopTimer } from "@/app/timing-actions";
import { createClient } from "@/lib/supabase/server";
import { Submit } from "./client";
import { Elapsed } from "./elapsed";

const runningLong = (since: string) => Date.now() - Date.parse(since) > 4 * 3600_000;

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
  if (error || !data?.length) return null;
  return (
    <div className="timerbar" role="status">
      {data.map((t) => {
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
