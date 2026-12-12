"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { accessFor, gapi, GcalError, type GEvent, type Link } from "@/lib/gcal";
import { addDays, calendarReady, refreshSources, type Source } from "@/lib/calendar";
import { loadMe } from "@/lib/home";
import { createAdmin } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { TZ } from "@/lib/time";

// Every change checks that the calendar belongs to your home before touching it.
async function sourceInHome(sourceId: string) {
  const { user, home } = await loadMe();
  if (!user || !home || !calendarReady()) return null;
  const db = createAdmin();
  const { data: src } = await db.from("calendar_sources").select("*").eq("id", sourceId).eq("home_id", home.id).maybeSingle<Source>();
  if (!src) return null;
  const { data: link } = await db.from("calendar_links").select("*").eq("id", src.link_id).maybeSingle<Link>();
  if (!link || link.broken) return null;
  return { src, link, user, home, db };
}

const done = () => {
  revalidatePath("/calendar", "layout");
  revalidatePath("/");
};

export async function setCalendarShown(sourceId: string, shown: boolean) {
  const ctx = await sourceInHome(sourceId);
  if (!ctx) return;
  await ctx.db.from("calendar_sources").update({ shown }).eq("id", sourceId);
  done();
}

export async function refreshCalendarList() {
  const { home } = await loadMe();
  if (!home || !calendarReady()) return;
  const db = createAdmin();
  const { data: links } = await db.from("calendar_links").select("*").eq("home_id", home.id).eq("broken", false);
  for (const l of (links ?? []) as Link[]) {
    try {
      await refreshSources(l);
    } catch (e) {
      console.error("calendar list refresh failed:", (e as Error).message);
    }
  }
  done();
}

// Only the person who connected an account can disconnect it.
export async function disconnectCalendar(linkId: string) {
  const { user, home } = await loadMe();
  if (!user || !home || !calendarReady()) return;
  const db = createAdmin();
  const { data: link } = await db.from("calendar_links").select("*").eq("id", linkId).eq("user_id", user.id).maybeSingle<Link>();
  if (!link) return;
  try {
    const access = await accessFor(link);
    await fetch(`${process.env.GOOGLE_REVOKE_URL || "https://oauth2.googleapis.com/revoke"}?token=${encodeURIComponent(access)}`, { method: "POST" });
  } catch {
    // Already gone at Google's end; just forget it here.
  }
  await db.from("calendar_links").delete().eq("id", linkId);
  done();
}

export type EventState = { error?: string } | null;

const timeOk = (t: string) => /^\d{2}:\d{2}$/.test(t);
const dateOk = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);

// Add a new event, or change one. Recurring events change just the one you opened.
export async function saveEvent(_prev: EventState, form: FormData): Promise<EventState> {
  const key = String(form.get("key") ?? "");
  const [keySource, eventId] = key ? key.split(":") : [String(form.get("source") ?? ""), ""];
  const ctx = await sourceInHome(keySource);
  if (!ctx) return { error: "That calendar isn't connected anymore." };
  if (!ctx.src.can_write) return { error: "That calendar is read-only." };

  const title = String(form.get("title") ?? "").trim().slice(0, 200);
  const allDay = form.get("allDay") === "on";
  const date = String(form.get("date") ?? "");
  const endDate = String(form.get("endDate") ?? "") || date;
  const start = String(form.get("start") ?? "");
  const end = String(form.get("end") ?? "");
  if (!title) return { error: "Give it a name." };
  if (!dateOk(date) || !dateOk(endDate)) return { error: "Pick a date." };

  const body: Partial<GEvent> & Record<string, unknown> = {
    summary: title,
    location: String(form.get("location") ?? "").trim().slice(0, 300),
    description: String(form.get("notes") ?? "").trim().slice(0, 4000),
  };
  if (allDay) {
    const last = endDate < date ? date : endDate;
    body.start = { date };
    body.end = { date: addDays(last, 1) };
  } else {
    if (!timeOk(start)) return { error: "Pick a start time, or make it all day." };
    const endTime = timeOk(end) ? end : `${String((Number(start.slice(0, 2)) + 1) % 24).padStart(2, "0")}${start.slice(2)}`;
    const endDay = endTime <= start ? addDays(date, 1) : date;
    body.start = { dateTime: `${date}T${start}:00`, timeZone: TZ };
    body.end = { dateTime: `${endDay}T${endTime}:00`, timeZone: TZ };
  }

  try {
    const access = await accessFor(ctx.link);
    const cal = encodeURIComponent(ctx.src.google_id);
    if (eventId) await gapi(access, `/calendars/${cal}/events/${encodeURIComponent(eventId)}`, { method: "PATCH", body });
    else await gapi(access, `/calendars/${cal}/events`, { method: "POST", body });
  } catch (e) {
    console.error("calendar save failed:", e instanceof GcalError ? e.code : "", (e as Error).message);
    return { error: "Google didn't take that change. Try again in a moment." };
  }
  done();
  redirect(`/calendar?d=${date}`);
}

export async function deleteEvent(key: string, back: string) {
  const [sourceId, eventId] = key.split(":");
  const ctx = await sourceInHome(sourceId);
  if (!ctx || !ctx.src.can_write || !eventId) return;
  try {
    const access = await accessFor(ctx.link);
    await gapi(access, `/calendars/${encodeURIComponent(ctx.src.google_id)}/events/${encodeURIComponent(eventId)}`, { method: "DELETE" });
  } catch (e) {
    console.error("calendar delete failed:", (e as Error).message);
  }
  done();
  redirect(back.startsWith("/") ? back : "/calendar");
}

// Weather location: a town and state, looked up once with Open-Meteo's free place search.
const STATES: Record<string, string> = { AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming" };

export type PlaceState = { ok?: string; error?: string } | null;

export async function saveWeatherPlace(_prev: PlaceState, form: FormData): Promise<PlaceState> {
  const { home } = await loadMe();
  if (!home) return { error: "Sign in first." };
  const raw = String(form.get("place") ?? "").trim();
  if (!raw) return { error: "Type a town, like “West Deptford, NJ”." };
  const [town, st] = raw.split(",").map((x) => x.trim());
  const state = st ? (STATES[st.toUpperCase()] ?? st) : "";
  const base = process.env.GEOCODE_URL || "https://geocoding-api.open-meteo.com/v1/search";
  try {
    const r = await fetch(`${base}?name=${encodeURIComponent(town)}&count=10&language=en&format=json`, { cache: "no-store" });
    const data = (await r.json()) as { results?: { name: string; latitude: number; longitude: number; admin1?: string; country_code?: string }[] };
    const hits = data.results ?? [];
    const pick = (state ? hits.find((h) => (h.admin1 ?? "").toLowerCase() === state.toLowerCase()) : undefined) ?? hits.find((h) => h.country_code === "US") ?? hits[0];
    if (!pick) return { error: "Couldn't find that town. Try “Town, ST”." };
    const label = `${pick.name}${pick.admin1 ? `, ${pick.admin1}` : ""}`;
    const supabase = await createClient();
    const { error } = await supabase.from("homes").update({ weather_place: label, weather_lat: pick.latitude, weather_lon: pick.longitude }).eq("id", home.id);
    if (error) return { error: "Couldn't save that. Run 0015_calendar.sql first." };
    done();
    return { ok: `Weather is for ${label}.` };
  } catch {
    return { error: "Couldn't look that up just now. Try again in a moment." };
  }
}
