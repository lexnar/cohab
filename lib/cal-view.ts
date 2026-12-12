import { addDays, type CalEvent } from "@/lib/calendar";
import { TZ } from "@/lib/time";

// The month grid: Sunday-first weeks covering the whole month.
export function monthGrid(month: string) {
  const first = `${month}-01`;
  const dow = new Date(`${first}T12:00:00Z`).getUTCDay();
  const start = addDays(first, -dow);
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0, 12)).toISOString().slice(0, 10);
  const weeks = Math.ceil((dow + Number(last.slice(8))) / 7);
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
  return { first, last, start, end: days[days.length - 1], days };
}

export const shiftMonth = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};

export const monthTitle = (month: string) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(`${month}-01T12:00:00Z`));
export const dayTitle = (day: string) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" }).format(new Date(`${day}T12:00:00Z`));

const clock = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" })
    .format(new Date(iso))
    .replace(":00", "")
    .replace(" AM", "a")
    .replace(" PM", "p");

// "9a", "9:30a–11a", "All day", "Until 3p" for a multi-day event on its last day.
export function timeLabel(e: CalEvent, day: string, long = false) {
  if (e.allDay) return long && e.startDay !== e.endDay ? "All day (several days)" : "All day";
  if (!e.start) return "";
  if (e.startDay !== day) return e.end ? `Until ${clock(e.end)}` : "";
  return long && e.end ? `${clock(e.start)}–${clock(e.end)}` : clock(e.start);
}

export const onDay = (e: CalEvent, day: string) => e.startDay <= day && e.endDay >= day;

// Google colors are hex; anything else falls back to the theme's accent.
export const safeColor = (c: string) => (/^#[0-9a-f]{3,8}$/i.test(c) ? c : "var(--accent)");

export const hhmm = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso)) : "";
