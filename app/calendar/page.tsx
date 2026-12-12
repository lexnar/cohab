import Link from "next/link";
import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { BillIcon } from "@/components/icons";
import { SkyIcon } from "@/components/weather";
import { calendarReady, loadEvents } from "@/lib/calendar";
import { dayTitle, monthGrid, monthTitle, onDay, safeColor, shiftMonth, timeLabel } from "@/lib/cal-view";
import { loadBills, money, occurrences } from "@/lib/bills";
import { loadMe } from "@/lib/home";
import { todayKey } from "@/lib/time";
import { loadWeather, sky } from "@/lib/weather";

export const metadata = { title: "Calendar · CoHab" };

const MAX_IN_CELL = 3;

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ m?: string; d?: string }> }) {
  const { user, home } = await loadMe();
  if (!user || !home) redirect("/");
  const q = await searchParams;
  const today = todayKey();
  const month = /^\d{4}-\d{2}$/.test(q.m ?? "") ? q.m! : /^\d{4}-\d{2}-\d{2}$/.test(q.d ?? "") ? q.d!.slice(0, 7) : today.slice(0, 7);
  const grid = monthGrid(month);
  const selected = /^\d{4}-\d{2}-\d{2}$/.test(q.d ?? "") ? q.d! : month === today.slice(0, 7) ? today : grid.first;

  const [cal, { bills }, weather] = await Promise.all([loadEvents(home.id, grid.start, grid.end), loadBills(home.id), loadWeather(home.id)]);
  const due = bills.filter((b) => !b.archived).flatMap((b) => occurrences(b, grid.start, grid.end).map((day) => ({ b, day })));

  const dayHref = (day: string) => `/calendar?m=${month}&d=${day}`;
  const selEvents = cal.events.filter((e) => onDay(e, selected));
  const selBills = due.filter((x) => x.day === selected);
  const selSky = weather?.days.get(selected);
  const canAdd = cal.writable.length > 0;

  return (
    <Shell active="calendar" wide>
      <header className="cal-head">
        <h1>{monthTitle(month)}</h1>
        <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          <Link className="btn small" href={`/calendar?m=${shiftMonth(month, -1)}`} aria-label="Previous month">‹</Link>
          {month !== today.slice(0, 7) && <Link className="btn small" href="/calendar">Today</Link>}
          <Link className="btn small" href={`/calendar?m=${shiftMonth(month, 1)}`} aria-label="Next month">›</Link>
          {canAdd && <Link className="btn small primary" href={`/calendar/event?date=${selected}`}>Add event</Link>}
          <Link className="link small" href="/calendar/settings">Calendars &amp; weather</Link>
        </div>
      </header>

      {!cal.connected && (
        <section className="card">
          <h2>Bring in your Google Calendar</h2>
          {calendarReady() ? (
            <>
              <p className="muted">Each of you can connect your own Google account. The calendars you choose show here for both of you, and you can add or change events from CoHab.</p>
              <a className="btn primary" href="/api/calendar/connect">Connect Google Calendar</a>
            </>
          ) : (
            <p className="muted">The Google connection needs its keys added in Vercel first (see the README). Bills and weather still show below.</p>
          )}
        </section>
      )}
      {cal.problems.map((p) => (
        <p key={p} className="banner quiet">
          {p}. <Link className="link" href="/calendar/settings">Calendars</Link>
        </p>
      ))}

      <div className="cal-wrap">
        <div className="cal" role="grid" aria-label={monthTitle(month)}>
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((w) => (
            <div key={w} className="cal-dow" role="columnheader">{w}</div>
          ))}
          {grid.days.map((day) => {
            const evs = cal.events.filter((e) => onDay(e, day));
            const bs = due.filter((x) => x.day === day);
            const items = [
              ...evs.map((e) => ({ k: e.key, color: safeColor(e.color), text: e.title, time: timeLabel(e, day), bill: false })),
              ...bs.map((x) => ({ k: `bill-${x.b.id}-${day}`, color: "", text: x.b.name, time: "", bill: true })),
            ];
            const w = weather?.days.get(day);
            const out = day.slice(0, 7) !== month;
            return (
              <Link
                key={day}
                href={dayHref(day)}
                role="gridcell"
                className={`cal-day${out ? " out" : ""}${day === today ? " today" : ""}`}
                aria-current={day === selected ? "date" : undefined}
                aria-label={`${dayTitle(day)}${items.length ? `, ${items.length} item${items.length > 1 ? "s" : ""}` : ""}`}
              >
                <span className="cal-num">
                  {Number(day.slice(8))}
                  {w && (
                    <span className="cal-sky">
                      <SkyIcon code={w.code} size={16} />
                      {w.hi}°
                    </span>
                  )}
                </span>
                <span className="cal-items">
                  {items.slice(0, MAX_IN_CELL).map((it) => (
                    <span key={it.k} className={`cal-ev${it.bill ? " bill" : ""}`}>
                      {it.bill ? <BillIcon size={12} /> : <i style={{ background: it.color }} />}
                      {it.time && <b>{it.time}</b>}
                      <span className="t">{it.text}</span>
                    </span>
                  ))}
                  {items.length > MAX_IN_CELL && <span className="cal-more">+{items.length - MAX_IN_CELL} more</span>}
                  {items.length > 0 && <span className="cal-dots" aria-hidden>{items.slice(0, 4).map((it) => <i key={it.k} style={{ background: it.bill ? "var(--muted)" : it.color }} />)}</span>}
                </span>
              </Link>
            );
          })}
        </div>

        <section className="card cal-side" aria-label={dayTitle(selected)}>
          <h2>{selected === today ? "Today" : dayTitle(selected)}</h2>
          {selected === today && <p className="muted small" style={{ marginTop: -6 }}>{dayTitle(selected)}</p>}
          {selSky && (
            <p className="row cal-weather">
              <SkyIcon code={selSky.code} size={28} />
              <span>
                {sky(selSky.code).label}, {selSky.hi}° / {selSky.lo}°{selSky.rain >= 20 ? `, ${selSky.rain}% chance of rain` : ""}
              </span>
            </p>
          )}
          {selEvents.length === 0 && selBills.length === 0 && <p className="muted">Nothing on the calendar.</p>}
          <ul className="cal-list">
            {selEvents.map((e) => (
              <li key={e.key}>
                <i style={{ background: safeColor(e.color) }} />
                <div>
                  <span className="muted small">{timeLabel(e, selected, true)} · {e.calendar}</span>
                  {e.canWrite ? (
                    <Link className="t" href={`/calendar/event?k=${encodeURIComponent(e.key)}&d=${selected}`}>{e.title}</Link>
                  ) : (
                    <span className="t">{e.title}</span>
                  )}
                  {e.location && <span className="muted small">{e.location}</span>}
                </div>
              </li>
            ))}
            {selBills.map(({ b }) => (
              <li key={b.id}>
                <BillIcon size={16} />
                <div>
                  <span className="muted small">Bill due{b.autopay ? " · autopay" : ""}</span>
                  <Link className="t" href={`/bill/${b.id}?back=${encodeURIComponent(dayHref(selected))}`}>
                    {b.name}
                    {b.amount != null ? ` · ${money(b.amount)}` : ""}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
          {canAdd && (
            <Link className="btn" href={`/calendar/event?date=${selected}`}>
              Add an event on this day
            </Link>
          )}
          {!weather && <Link className="link small" href="/calendar/settings#weather">Add weather</Link>}
        </section>
      </div>
    </Shell>
  );
}
