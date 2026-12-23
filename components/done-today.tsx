import { createClient } from "@/lib/supabase/server";
import { nameOf, type Profile } from "@/lib/home";
import { TZ, todayKey } from "@/lib/time";

type Row = { id: string; user_id: string; done_at: string; minutes?: number | null; chores: { name: string } | null };

// Midnight today, in the home's time zone, as a UTC instant.
function startOfToday() {
  const off = new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: "shortOffset" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName")?.value ?? "GMT-5";
  const m = off.match(/GMT([+-]\d{1,2})(?::(\d{2}))?/);
  const hours = m ? Number(m[1]) : -5;
  const mins = m?.[2] ? Number(m[2]) * Math.sign(hours || 1) : 0;
  return new Date(Date.parse(`${todayKey()}T00:00:00Z`) - (hours * 60 + mins) * 60_000).toISOString();
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).replace(":00", "").replace(" AM", "a").replace(" PM", "p");

// What got done today, by either of you: a quiet record, not a scoreboard.
export async function DoneToday({ homeId, meId, members, together }: { homeId: string; meId: string; members: Profile[]; together: number }) {
  const supabase = await createClient();
  const since = startOfToday();
  const first = await supabase.from("completions").select("id, user_id, done_at, minutes, chores(name)").eq("home_id", homeId).gte("done_at", since).order("done_at", { ascending: false }).limit(60);
  const data: unknown = first.error
    ? (await supabase.from("completions").select("id, user_id, done_at, chores(name)").eq("home_id", homeId).gte("done_at", since).order("done_at", { ascending: false }).limit(60)).data
    : first.data;
  const rows = (data ?? []) as Row[];
  const shown = rows.slice(0, 6);
  return (
    <section className="card stack done-today" aria-label="Done today">
      <div className="row between">
        <h2>Done today</h2>
        <span className="muted small">{together} this week, together</span>
      </div>
      {rows.length === 0 ? (
        <p className="muted small">Nothing logged yet today. Anything already done? Catch up below.</p>
      ) : (
        <ul className="donelist">
          {shown.map((r) => (
            <li key={r.id}>
              <span className="muted small">{clock(r.done_at)}</span>
              <span className="t">{r.chores?.name ?? "Something"}</span>
              <span className="muted small">
                {nameOf(members, r.user_id, meId, "")}
                {r.minutes ? ` · ${Math.round(r.minutes)} min` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
      {rows.length > shown.length && (
        <details>
          <summary className="link small">{rows.length - shown.length} more today</summary>
          <ul className="donelist" style={{ marginTop: 8 }}>
            {rows.slice(shown.length).map((r) => (
              <li key={r.id}>
                <span className="muted small">{clock(r.done_at)}</span>
                <span className="t">{r.chores?.name ?? "Something"}</span>
                <span className="muted small">{nameOf(members, r.user_id, meId, "")}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
