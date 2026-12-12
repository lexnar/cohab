import Link from "next/link";
import { SkyIcon } from "./weather";
import { loadEvents } from "@/lib/calendar";
import { safeColor, timeLabel } from "@/lib/cal-view";
import { todayKey } from "@/lib/time";
import { loadWeather, sky } from "@/lib/weather";

// Today at a glance on Home: the weather and what's on the calendar. Streams in on its own,
// so Home never waits on Google or the forecast.
export async function TodayCard({ homeId }: { homeId: string }) {
  const today = todayKey();
  const [cal, weather] = await Promise.all([loadEvents(homeId, today, today), loadWeather(homeId)]);
  const w = weather?.days.get(today);
  if (!cal.connected && !weather) return null;
  const events = cal.events;
  const shown = events.slice(0, 4);
  return (
    <Link href="/calendar" className="card today-card" style={{ color: "inherit", textDecoration: "none" }}>
      <div className="row between">
        <h2>Today</h2>
        {weather?.place && <span className="muted small">{weather.place.split(",")[0]}</span>}
      </div>
      {weather?.now && (
        <div className="today-sky">
          <SkyIcon code={weather.now.code} size={34} />
          <strong>{weather.now.temp}°</strong>
          {w && (
            <span className="muted small">
              {sky(w.code).label} · {w.hi}° / {w.lo}°{w.rain >= 20 ? ` · ${w.rain}% rain` : ""}
            </span>
          )}
        </div>
      )}
      {cal.connected && (
        <ul className="cal-list">
          {shown.length === 0 && <li className="muted">Nothing on the calendar today.</li>}
          {shown.map((e) => (
            <li key={e.key}>
              <i style={{ background: safeColor(e.color) }} />
              <div>
                <span className="muted small">{timeLabel(e, today, true)}</span>
                <span className="t">{e.title}</span>
              </div>
            </li>
          ))}
          {events.length > shown.length && <li className="muted small">+{events.length - shown.length} more</li>}
        </ul>
      )}
    </Link>
  );
}
