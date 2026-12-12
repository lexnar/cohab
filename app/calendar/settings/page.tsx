import { redirect } from "next/navigation";
import { Back, Shell } from "@/components/shell";
import { CalendarToggle, WeatherPlace } from "@/components/calendar";
import { Submit } from "@/components/client";
import { disconnectCalendar, refreshCalendarList } from "@/app/calendar-actions";
import { calendarReady, loadCalendarSetup } from "@/lib/calendar";
import { loadMe, nameOf } from "@/lib/home";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Calendars · CoHab" };

const NOTES: Record<string, string> = {
  ok: "Connected. Pick which calendars to show below.",
  declined: "Google wasn't given permission, so nothing changed.",
  expired: "That took a little too long. Try connecting again.",
  setup: "The Google keys aren't in Vercel yet (see the README).",
  norefresh: "Google didn't send a lasting permission. Remove CoHab at myaccount.google.com → Security → Third-party access, then connect again.",
  save: "Couldn't save the connection. Run 0015_calendar.sql in Supabase first.",
  google: "Google didn't finish connecting. Try again in a moment.",
};

export default async function CalendarSettings({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const q = await searchParams;
  const note = q.ok ? NOTES.ok : q.e ? (NOTES[q.e] ?? null) : null;
  const { links, sources } = await loadCalendarSetup(home.id);
  const supabase = await createClient();
  const { data: h } = await supabase.from("homes").select("weather_place").eq("id", home.id).maybeSingle();

  return (
    <Shell active="calendar">
      <Back href="/calendar" label="Calendar" />
      <h1>Calendars &amp; weather</h1>
      {note && <p className="banner quiet">{note}</p>}

      <section className="card stack">
        <h2>Google accounts</h2>
        {!calendarReady() && <p className="muted">Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Vercel to turn this on (see the README).</p>}
        {calendarReady() && links.length === 0 && <p className="muted">None yet. Each of you can connect your own; the calendars you pick show for both of you.</p>}
        {links.map((l) => (
          <div key={l.id} className="stack" style={{ gap: 6, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
            <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
              <span>
                <strong>{l.google_email || "Google account"}</strong>
                <span className="muted small"> · {nameOf(members, l.user_id, user.id, "someone")}</span>
                {l.broken && <span className="muted small"> · needs reconnecting</span>}
              </span>
              {l.user_id === user.id && (
                <form action={disconnectCalendar.bind(null, l.id)}>
                  <Submit className="link" pendingText="Disconnecting…">Disconnect</Submit>
                </form>
              )}
            </div>
            {sources
              .filter((s) => s.link_id === l.id)
              .map((s) => (
                <CalendarToggle key={s.id} id={s.id} shown={s.shown} name={`${s.name}${s.can_write ? "" : " (view only)"}`} color={s.color} />
              ))}
          </div>
        ))}
        {calendarReady() && (
          <div className="row" style={{ flexWrap: "wrap" }}>
            <a className="btn primary" href="/api/calendar/connect">
              {links.some((l) => l.user_id === user.id) ? "Connect another Google account" : "Connect Google Calendar"}
            </a>
            {links.length > 0 && (
              <form action={refreshCalendarList}>
                <Submit className="btn" pendingText="Checking…">Check for new calendars</Submit>
              </form>
            )}
          </div>
        )}
        {links.some((l) => l.broken) && <p className="muted small">To reconnect, tap Connect again with the same Google account.</p>}
      </section>

      <section className="card stack" id="weather">
        <h2>Weather</h2>
        <p className="muted small">Shows on the calendar and on Home. From Open-Meteo, in °F.</p>
        <WeatherPlace place={h?.weather_place ?? ""} />
      </section>
    </Shell>
  );
}
