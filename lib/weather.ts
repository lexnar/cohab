import { createClient } from "@/lib/supabase/server";
import { TZ } from "@/lib/time";

// Daily forecast from Open-Meteo (free, no key), in °F, for the home's town.
export type Day = { day: string; code: number; hi: number; lo: number; rain: number };
export type Now = {
  temp: number;
  code: number;
  cloud: number; // % of the sky
  rain: number; // mm in the last hour
  snow: number; // cm in the last hour
  wind: number; // mph
  snowDepth: number; // m of snow on the ground
};
export type Weather = { place: string; days: Map<string, Day>; now: Now | null; sun: { rise: number; set: number } | null }; // epoch ms

export async function loadWeather(homeId: string): Promise<Weather | null> {
  const supabase = await createClient();
  const { data: h, error } = await supabase.from("homes").select("weather_place, weather_lat, weather_lon").eq("id", homeId).maybeSingle();
  if (error || !h) return null;
  // No town picked yet in Calendar settings: use home (West Deptford, NJ) so the house and the
  // Today card still get real weather.
  const lat = h.weather_lat ?? 39.8437;
  const lon = h.weather_lon ?? -75.1838;
  const place = h.weather_place ?? (h.weather_lat == null ? "West Deptford" : "");
  const base = process.env.WEATHER_URL || "https://api.open-meteo.com/v1/forecast";
  const q = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset",
    current: "temperature_2m,weather_code,cloud_cover,precipitation,snowfall,wind_speed_10m,snow_depth",
    wind_speed_unit: "mph",
    temperature_unit: "fahrenheit",
    timezone: TZ,
    forecast_days: "16",
  });
  try {
    let r = await fetch(`${base}?${q}`, { next: { revalidate: 1800 } });
    if (!r.ok) {
      console.error("weather: detailed request failed", r.status, (await r.text()).slice(0, 300));
      // If the detailed request is ever refused, fall back to the basic one so the forecast stays.
      q.set("current", "temperature_2m,weather_code");
      q.set("daily", "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max");
      r = await fetch(`${base}?${q}`, { next: { revalidate: 1800 } });
      if (!r.ok) {
        console.error("weather: basic request failed", r.status);
        return null;
      }
    }
    const d = await r.json();
    const days = new Map<string, Day>();
    (d.daily?.time ?? []).forEach((day: string, i: number) =>
      days.set(day, {
        day,
        code: d.daily.weather_code[i],
        hi: Math.round(d.daily.temperature_2m_max[i]),
        lo: Math.round(d.daily.temperature_2m_min[i]),
        rain: d.daily.precipitation_probability_max?.[i] ?? 0,
      }),
    );
    const c = d.current;
    const now: Now | null = c
      ? { temp: Math.round(c.temperature_2m), code: c.weather_code, cloud: c.cloud_cover ?? 0, rain: c.precipitation ?? 0, snow: c.snowfall ?? 0, wind: c.wind_speed_10m ?? 0, snowDepth: c.snow_depth ?? 0 }
      : null;
    const sun = d.daily?.sunrise?.[0] && d.daily?.sunset?.[0] ? { rise: localToEpoch(d.daily.sunrise[0]), set: localToEpoch(d.daily.sunset[0]) } : null;
    return { place, days, now, sun };
  } catch (e) {
    console.error("weather: request threw", e);
    return null;
  }
}

// Open-Meteo gives local wall-clock times without an offset ("2026-12-30T07:20"). Turn one into
// a real moment, reading it as home time.
function localToEpoch(local: string): number {
  const [d, t = "00:00"] = local.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const [hh, mm] = t.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, day, hh, mm);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(guess)).map((p) => [p.type, p.value]));
  const asHome = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  return guess - (asHome - guess);
}

export { sky } from "./sky";
