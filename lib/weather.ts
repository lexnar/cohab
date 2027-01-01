import { createClient } from "@/lib/supabase/server";
import { TZ } from "@/lib/time";
import { FALLBACK, nowFrom, openMeteoUrl, sunFrom } from "./weather-parse";
export { FALLBACK, openMeteoUrl } from "./weather-parse";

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

// Where to ask for weather: the town picked in Calendar settings, or home.
export async function weatherCoords(homeId: string): Promise<{ lat: number; lon: number }> {
  const supabase = await createClient();
  const { data: h } = await supabase.from("homes").select("weather_lat, weather_lon").eq("id", homeId).maybeSingle();
  return { lat: h?.weather_lat ?? FALLBACK.lat, lon: h?.weather_lon ?? FALLBACK.lon };
}

export async function loadWeather(homeId: string): Promise<Weather | null> {
  const supabase = await createClient();
  const { data: h, error } = await supabase.from("homes").select("weather_place, weather_lat, weather_lon").eq("id", homeId).maybeSingle();
  if (error || !h) return null;
  // No town picked yet in Calendar settings: use home (West Deptford, NJ) so the house and the
  // Today card still get real weather.
  const lat = h.weather_lat ?? FALLBACK.lat;
  const lon = h.weather_lon ?? FALLBACK.lon;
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
    const now = nowFrom(d);
    const sun = sunFrom(d);
    return { place, days, now, sun };
  } catch (e) {
    console.error("weather: request threw", e);
    return null;
  }
}

export { sky } from "./sky";
