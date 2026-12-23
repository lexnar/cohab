import Link from "next/link";
import { redirect } from "next/navigation";
import { undoCompletion } from "../actions";
import { CheckIcon, MailIcon } from "@/components/icons";
import { Shell } from "@/components/shell";
import { aboutChores, loadHouse, loadMe, loadNotesFor, nameOf } from "@/lib/home";
import { safeNext } from "@/lib/safe";
import { Submit } from "@/components/client";
import { setMinutes, startTimer } from "../timing-actions";
import { nudgeCountdown } from "../countdown-actions";
import { createClient } from "@/lib/supabase/server";
import { fmtMinutes } from "@/lib/insights";

export const metadata = { title: "Done · CoHab" };

// Right after a chore: a calm "done", whether it opened something, and an easy way to
// leave the other person a note. Undo is right there in case of a mis-tap.
export default async function DonePage({ searchParams }: { searchParams: Promise<{ c?: string; d?: string; o?: string; back?: string; tap?: string; already?: string; took?: string; timing?: string }> }) {
  const sp = await searchParams;
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const back = safeNext(sp.back);
  const [house, notes] = await Promise.all([loadHouse(home.id, user.id, members.length), loadNotesFor(home.id, user.id)]);
  const c = house.chores.find((x) => x.id === sp.c);
  const opened = Number(sp.o ?? 0) > 0;
  const others = members.filter((m) => m.id !== user.id);
  const pendingFrom = notes.next ? notes.pending.find((n) => n.id === notes.next?.id) : null;

  // Timing for this entry, if the timing columns are there yet (0016_timing.sql).
  const supabase = await createClient();
  const { data: row, error: noTiming } = sp.d
    ? await supabase.from("completions").select("minutes, timer_started_at, user_id").eq("id", sp.d).maybeSingle()
    : { data: null, error: null };
  const canTime = Boolean(sp.d && !sp.already && !noTiming && row && row.user_id === user.id);
  const took = Number(sp.took ?? row?.minutes ?? 0);
  const running = Boolean(row?.timer_started_at);
  const { data: cd } = sp.d
    ? await supabase.from("countdowns").select("id, label, ends_at, cleared_at, then_chore_id").eq("completion_id", sp.d).maybeSingle()
    : { data: null };
  const here = `/done?${new URLSearchParams(Object.entries(sp).filter(([k, v]) => v != null && k !== "took" && k !== "timing") as [string, string][])}`;

  return (
    <Shell active={null}>
      <div className="banner ok" style={{ marginTop: 8 }}>
        <span style={{ flex: "none", width: 40, height: 40, borderRadius: "50%", background: "var(--ok)", color: "#fff", display: "grid", placeItems: "center" }}>
          <CheckIcon />
        </span>
        <span>
          <strong style={{ display: "block", fontSize: "1.1em" }}>{c ? `${c.name}: ${sp.already ? "already done" : "done"}` : "Done"}</strong>
          <span className="small">
            {sp.already
              ? `Already logged${c?.lastByName ? ` by ${c.lastByName}` : ""}${c?.twice ? " for this part of the day" : ""}, so nothing new was added.`
              : sp.tap
                ? "Logged with a tap. Thank you."
                : "That helps. Thank you."}
          </span>
        </span>
      </div>

      {cd && !cd.cleared_at && (
        <section className="card stack" style={{ gap: 8 }}>
          <h2 style={{ margin: 0 }}>{cd.label} started</h2>
          <p style={{ margin: 0 }}>
            Done around <strong>{new Date(cd.ends_at).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" })}</strong>. You&rsquo;ll both get a nudge when it&rsquo;s done, and it shows at the top of every screen until then.
          </p>
          <div className="row wrap" style={{ gap: 6 }}>
            <span className="small muted">This load:</span>
            {[-10, -5, 5, 10].map((m) => (
              <form key={m} action={nudgeCountdown.bind(null, cd.id, m, here)}>
                <Submit className="btn small outline">{m > 0 ? `+${m}` : m} min</Submit>
              </form>
            ))}
          </div>
        </section>
      )}
      {canTime && took > 0 && !running && <p className="banner quiet">Took {fmtMinutes(took)}. Saved, so CoHab learns how long this really takes.</p>}
      {canTime && running && (
        <p className="banner quiet">
          Timer&rsquo;s running. {sp.tap || sp.timing ? "Tap the tag again when you’re done" : "Tap Stop at the top when you’re done"}.
        </p>
      )}
      {canTime && !running && !(took > 0) && (
        <section className="card stack" style={{ gap: 10 }}>
          <h2 style={{ margin: 0 }}>How long did it take?</h2>
          <p className="muted small" style={{ marginTop: -6 }}>Optional. A rough guess is plenty; it helps CoHab learn the real effort.</p>
          <div className="row wrap" style={{ gap: 6 }}>
            {[5, 10, 15, 30, 45, 60, 90].map((m) => (
              <form key={m} action={setMinutes.bind(null, sp.d!, m, here)}>
                <Submit className="btn small outline">{fmtMinutes(m)}</Submit>
              </form>
            ))}
          </div>
          <form action={startTimer.bind(null, sp.d!, here)}>
            <Submit className="btn" pendingText="Starting…">Just starting? Start a timer</Submit>
          </form>
          {sp.tap && <p className="muted small" style={{ margin: 0 }}>With a timer running, tap the same tag again when you finish and it stops.</p>}
        </section>
      )}

      {opened && (
        <Link href="/notes" className="banner warm">
          <MailIcon />
          <strong style={{ fontWeight: 600 }}>Something just opened in your notes</strong>
        </Link>
      )}
      {!opened && pendingFrom && notes.next && (
        <div className="locked">
          <MailIcon />
          <span>
            {nameOf(members, pendingFrom.from_id)}&apos;s note: {aboutChores(notes.next.remaining)} to open
          </span>
        </div>
      )}

      {others.length > 0 && (
        <div className="card">
          <h2>Leave one for {others.length === 1 ? others[0].display_name || "them" : "someone"}?</h2>
          <p className="muted">Optional. A few words, a doodle or a photo.</p>
          <Link href="/notes/new" className="btn primary">
            Write or draw a note
          </Link>
        </div>
      )}

      <div className="grid2" style={{ marginTop: "auto" }}>
        {sp.d && !sp.already ? (
          <form action={undoCompletion.bind(null, sp.d, back)}>
            <Submit className="btn block">
              Undo
            </Submit>
          </form>
        ) : (
          <span />
        )}
        <Link href={back} className="btn primary">
          Back
        </Link>
      </div>
    </Shell>
  );
}
