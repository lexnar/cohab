// Dates in the home's time zone, said plainly. "Last done" is a fact, never a warning:
// no "overdue", no counting missed days.

export const TZ = "America/New_York";

export function dayKey(d: Date | string | number, tz = TZ): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(d));
}

export const todayKey = (tz = TZ) => dayKey(Date.now(), tz);

export function timeOfDay(d: Date | string, tz = TZ) {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(d));
}

// "today 9:15 AM", "yesterday", "Monday", "Wed, Dec 2", "Nov 12, 2025".
export function lastDoneLabel(d: Date | string | null, tz = TZ): string {
  if (!d) return "Not done yet";
  const date = new Date(d);
  const key = dayKey(date, tz);
  const today = todayKey(tz);
  const diff = Math.round((new Date(`${today}T12:00:00Z`).getTime() - new Date(`${key}T12:00:00Z`).getTime()) / 86400000);
  if (diff <= 0) return `today ${timeOfDay(date, tz)}`;
  if (diff === 1) return "yesterday";
  if (diff < 7) return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long" }).format(date);
  const sameYear = key.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat("en-US", sameYear ? { timeZone: tz, weekday: "short", month: "short", day: "numeric" } : { timeZone: tz, month: "short", day: "numeric", year: "numeric" }).format(date);
}

export function greeting(tz = TZ) {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Hi" : "Good evening";
}

// The start of this week (Monday) in the home's time zone, as an ISO instant (approximate,
// fine for "this week" totals).
export function weekStartIso(tz = TZ) {
  const today = todayKey(tz);
  const d = new Date(`${today}T12:00:00Z`);
  const back = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - back * 86400000 - 12 * 3600000).toISOString();
}
