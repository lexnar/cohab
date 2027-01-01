// Safe in the browser: turning an Open-Meteo answer into what the house needs.
import { TZ } from "@/lib/time";
import type { Now } from "./weather";

export const FALLBACK = { lat: 39.8437, lon: -75.1838 }; // West Deptford, NJ

// Just what the painted house needs, for asking straight from the browser.
export function openMeteoUrl(lat: number, lon: number) {
  const q = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    daily: "sunrise,sunset",
    current: "temperature_2m,weather_code,cloud_cover,precipitation,snowfall,wind_speed_10m,snow_depth",
    wind_speed_unit: "mph",
    temperature_unit: "fahrenheit",
    timezone: TZ,
    forecast_days: "1",
  });
  return `https://api.open-meteo.com/v1/forecast?${q}`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function nowFrom(d: any): Now | null {
  const c = d?.current;
  return c
    ? { temp: Math.round(c.temperature_2m), code: c.weather_code, cloud: c.cloud_cover ?? 0, rain: c.precipitation ?? 0, snow: c.snowfall ?? 0, wind: c.wind_speed_10m ?? 0, snowDepth: c.snow_depth ?? 0 }
    : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function sunFrom(d: any): { rise: number; set: number } | null {
  return d?.daily?.sunrise?.[0] && d?.daily?.sunset?.[0] ? { rise: localToEpoch(d.daily.sunrise[0]), set: localToEpoch(d.daily.sunset[0]) } : null;
}

// Open-Meteo gives local wall-clock times without an offset ("2026-12-30T07:20"). Turn one into
// a real moment, reading it as home time.
export function localToEpoch(local: string): number {
  const [d, t = "00:00"] = local.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const [hh, mm] = t.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, day, hh, mm);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(guess)).map((p) => [p.type, p.value]));
  const asHome = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  return guess - (asHome - guess);
}
