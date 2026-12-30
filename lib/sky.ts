// Safe to use in the browser: no server imports.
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
