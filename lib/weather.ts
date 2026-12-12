import { createClient } from "@/lib/supabase/server";
import { TZ } from "@/lib/time";

// Daily forecast from Open-Meteo (free, no key), in °F, for the home's town.
export type Day = { day: string; code: number; hi: number; lo: number; rain: number };
export type Weather = { place: string; days: Map<string, Day>; now: { temp: number; code: number } | null };

export async function loadWeather(homeId: string): Promise<Weather | null> {
  const supabase = await createClient();
  const { data: h, error } = await supabase.from("homes").select("weather_place, weather_lat, weather_lon").eq("id", homeId).maybeSingle();
  if (error || !h || h.weather_lat == null || h.weather_lon == null) return null;
  const base = process.env.WEATHER_URL || "https://api.open-meteo.com/v1/forecast";
  const q = new URLSearchParams({
    latitude: String(h.weather_lat),
    longitude: String(h.weather_lon),
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    current: "temperature_2m,weather_code",
    temperature_unit: "fahrenheit",
    timezone: TZ,
    forecast_days: "16",
  });
  try {
    const r = await fetch(`${base}?${q}`, { next: { revalidate: 1800 } });
    if (!r.ok) return null;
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
    const now = d.current ? { temp: Math.round(d.current.temperature_2m), code: d.current.weather_code } : null;
    return { place: h.weather_place ?? "", days, now };
  } catch {
    return null;
  }
}

// WMO weather codes, said plainly.
export function sky(code: number): { label: string; kind: "sun" | "partly" | "cloud" | "fog" | "rain" | "snow" | "storm" } {
  if (code === 0) return { label: "Clear", kind: "sun" };
  if (code <= 2) return { label: "Partly cloudy", kind: "partly" };
  if (code === 3) return { label: "Cloudy", kind: "cloud" };
  if (code === 45 || code === 48) return { label: "Fog", kind: "fog" };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: "Snow", kind: "snow" };
  if (code >= 95) return { label: "Storms", kind: "storm" };
  if (code >= 51) return { label: code <= 57 ? "Drizzle" : "Rain", kind: "rain" };
  return { label: "Cloudy", kind: "cloud" };
}
