import { FALLBACK, openMeteoUrl } from "@/lib/weather";

// Open /api/weather-check to see what the weather service tells the server (no personal data).
export const dynamic = "force-dynamic";
export async function GET() {
  const url = openMeteoUrl(FALLBACK.lat, FALLBACK.lon);
  try {
    const r = await fetch(url, { cache: "no-store" });
    const body = await r.text();
    return Response.json({ ok: r.ok, status: r.status, answer: body.slice(0, 600), override: process.env.WEATHER_URL ? "WEATHER_URL is set on the server" : null });
  } catch (e) {
    return Response.json({ ok: false, error: String(e), override: process.env.WEATHER_URL ? "WEATHER_URL is set on the server" : null });
  }
}
