import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { authUrl } from "@/lib/gcal";
import { calendarReady } from "@/lib/calendar";
import { loadMe } from "@/lib/home";

export const dynamic = "force-dynamic";

// Sends you to Google to let CoHab use your calendars. A random "state" in a short-lived
// cookie makes sure the answer that comes back is the one this browser asked for.
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  if (!calendarReady()) return NextResponse.redirect(`${origin}/calendar/settings?e=setup`);
  const { user, home } = await loadMe();
  if (!user || !home) return NextResponse.redirect(`${origin}/`);
  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(authUrl(`${origin}/api/calendar/callback`, state));
  res.cookies.set("cohab-gcal-state", state, { httpOnly: true, secure: origin.startsWith("https"), sameSite: "lax", maxAge: 600, path: "/api/calendar" });
  return res;
}
