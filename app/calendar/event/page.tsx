import Link from "next/link";
import { redirect } from "next/navigation";
import { Shell, Back } from "@/components/shell";
import { EventForm } from "@/components/calendar";
import { loadEvents } from "@/lib/calendar";
import { hhmm } from "@/lib/cal-view";
import { loadMe } from "@/lib/home";
import { todayKey } from "@/lib/time";

export const metadata = { title: "Event · CoHab" };

export default async function EventPage({ searchParams }: { searchParams: Promise<{ k?: string; d?: string; date?: string }> }) {
  const { user, home } = await loadMe();
  if (!user || !home) redirect("/");
  const q = await searchParams;
  const ok = (s?: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s ?? "") ? s! : null);
  const day = ok(q.d) ?? ok(q.date) ?? todayKey();
  const cal = await loadEvents(home.id, day, day);
  const ev = q.k ? cal.events.find((e) => e.key === q.k) : undefined;
  const back = `/calendar?d=${day}`;

  if (q.k && !ev) {
    return (
      <Shell active="calendar">
        <Back href={back} label="Calendar" />
        <h1>Event</h1>
        <p className="muted">That event isn&rsquo;t on the calendar anymore, or it moved.</p>
      </Shell>
    );
  }
  if (!cal.writable.length) {
    return (
      <Shell active="calendar">
        <Back href={back} label="Calendar" />
        <h1>Add an event</h1>
        <p className="muted">
          Connect a Google calendar you can write to first. <Link className="link" href="/calendar/settings">Calendars</Link>
        </p>
      </Shell>
    );
  }

  return (
    <Shell active="calendar">
      <Back href={back} label="Calendar" />
      <h1>{ev ? "Change event" : "Add an event"}</h1>
      <EventForm
        back={back}
        calendars={cal.writable.map((s) => ({ id: s.id, name: s.name, color: s.color, primary: s.is_primary }))}
        event={
          ev && {
            key: ev.key,
            sourceId: ev.sourceId,
            title: ev.title === "(No title)" ? "" : ev.title,
            allDay: ev.allDay,
            date: ev.startDay,
            endDate: ev.endDay,
            start: hhmm(ev.start),
            end: hhmm(ev.end),
            location: ev.location,
            notes: ev.notes,
            calendar: ev.calendar,
            recurring: ev.recurring,
          }
        }
        date={day}
      />
    </Shell>
  );
}
