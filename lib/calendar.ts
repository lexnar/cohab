import { accessFor, gapi, gcalConfigured, type GCalendar, type GEvent, type Link } from "@/lib/gcal";
import { adminConfigured, createAdmin } from "@/lib/supabase/admin";
import { dayKey, TZ } from "@/lib/time";

export type Source = { id: string; home_id: string; link_id: string; google_id: string; name: string; color: string; shown: boolean; can_write: boolean; is_primary: boolean };
export type LinkRow = Omit<Link, "refresh_sealed" | "access_sealed" | "access_expires"> & { created_at: string };

export type CalEvent = {
  key: string; // sourceId:eventId
  sourceId: string;
  eventId: string;
  title: string;
  allDay: boolean;
  startDay: string;
  endDay: string; // last day it covers (inclusive)
  start: string | null; // ISO for timed events
  end: string | null;
  location: string;
  notes: string;
  color: string;
  calendar: string;
  canWrite: boolean;
  recurring: boolean;
};

const addDays = (k: string, n: number) => new Date(Date.parse(`${k}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export { addDays };

export function toCalEvent(src: Source, e: GEvent): CalEvent | null {
  if (e.status === "cancelled") return null;
  const allDay = Boolean(e.start.date);
  const startDay = allDay ? e.start.date! : dayKey(e.start.dateTime!, TZ);
  const endDay = allDay ? addDays(e.end.date ?? e.start.date!, -1) : dayKey(new Date(Date.parse(e.end.dateTime ?? e.start.dateTime!) - 1), TZ);
  return {
    key: `${src.id}:${e.id}`,
    sourceId: src.id,
    eventId: e.id,
    title: e.summary?.trim() || "(No title)",
    allDay,
    startDay,
    endDay: endDay < startDay ? startDay : endDay,
    start: allDay ? null : e.start.dateTime!,
    end: allDay ? null : (e.end.dateTime ?? null),
    location: e.location ?? "",
    notes: e.description ?? "",
    color: src.color,
    calendar: src.name,
    canWrite: src.can_write,
    recurring: Boolean(e.recurringEventId),
  };
}

export const calendarReady = () => gcalConfigured && adminConfigured;

async function linksFor(homeId: string) {
  const db = createAdmin();
  const [{ data: links }, { data: sources }] = await Promise.all([
    db.from("calendar_links").select("*").eq("home_id", homeId).order("created_at"),
    db.from("calendar_sources").select("*").eq("home_id", homeId).order("is_primary", { ascending: false }).order("name"),
  ]);
  return { links: (links ?? []) as Link[], sources: (sources ?? []) as Source[] };
}

// The connected accounts and their calendars, without any secrets.
export async function loadCalendarSetup(homeId: string) {
  if (!calendarReady()) return { links: [] as LinkRow[], sources: [] as Source[] };
  const { links, sources } = await linksFor(homeId);
  return {
    links: links.map((l) => ({ id: l.id, home_id: l.home_id, user_id: l.user_id, google_email: l.google_email, broken: l.broken, created_at: (l as Link & { created_at: string }).created_at })),
    sources,
  };
}

// Everything on the shown calendars between two days (inclusive), from Google, live.
export async function loadEvents(homeId: string, from: string, to: string) {
  const empty = { events: [] as CalEvent[], connected: false, problems: [] as string[], writable: [] as Source[] };
  if (!calendarReady()) return empty;
  const { links, sources } = await linksFor(homeId);
  if (!links.length) return empty;
  const byLink = new Map(links.map((l) => [l.id, l]));
  const shown = sources.filter((s) => s.shown && !byLink.get(s.link_id)?.broken);
  const problems = links.filter((l) => l.broken).map((l) => `${l.google_email || "A Google account"} needs reconnecting`);
  const timeMin = new Date(Date.parse(`${addDays(from, -1)}T00:00:00Z`)).toISOString();
  const timeMax = new Date(Date.parse(`${addDays(to, 2)}T00:00:00Z`)).toISOString();

  const results = await Promise.all(
    shown.map(async (s) => {
      try {
        const access = await accessFor(byLink.get(s.link_id)!);
        const q = new URLSearchParams({ timeMin, timeMax, singleEvents: "true", orderBy: "startTime", maxResults: "500" });
        const r = await gapi<{ items?: GEvent[] }>(access, `/calendars/${encodeURIComponent(s.google_id)}/events?${q}`);
        return (r.items ?? []).map((e) => toCalEvent(s, e)).filter((e): e is CalEvent => Boolean(e));
      } catch (e) {
        console.error("calendar fetch failed:", s.name, (e as Error).message);
        problems.push(`Couldn't load ${s.name} just now`);
        return [];
      }
    }),
  );
  const events = results
    .flat()
    .filter((e) => e.endDay >= from && e.startDay <= to)
    .sort((a, b) => (a.startDay === b.startDay ? (a.allDay === b.allDay ? (a.start ?? "").localeCompare(b.start ?? "") : a.allDay ? -1 : 1) : a.startDay.localeCompare(b.startDay)));
  const writable = sources.filter((s) => s.can_write && !byLink.get(s.link_id)?.broken);
  return { events, connected: true, problems: [...new Set(problems)], writable };
}

// Pull a Google account's calendar list into calendar_sources (new ones start hidden,
// except the main calendar).
export async function refreshSources(link: Link) {
  const db = createAdmin();
  const access = await accessFor(link);
  const r = await gapi<{ items?: GCalendar[] }>(access, "/users/me/calendarList?maxResults=250");
  const { data: existing } = await db.from("calendar_sources").select("google_id").eq("link_id", link.id);
  const have = new Set((existing ?? []).map((x) => x.google_id));
  for (const c of r.items ?? []) {
    const row = {
      home_id: link.home_id,
      link_id: link.id,
      google_id: c.id,
      name: c.summaryOverride || c.summary || "Calendar",
      color: c.backgroundColor ?? "",
      can_write: c.accessRole === "owner" || c.accessRole === "writer",
      is_primary: Boolean(c.primary),
    };
    if (have.has(c.id)) await db.from("calendar_sources").update(row).eq("link_id", link.id).eq("google_id", c.id);
    else await db.from("calendar_sources").insert({ ...row, shown: Boolean(c.primary) });
  }
}
