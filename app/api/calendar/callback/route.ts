import { NextResponse, type NextRequest } from "next/server";
import { emailFromIdToken, exchangeCode, seal, type Link } from "@/lib/gcal";
import { calendarReady, refreshSources } from "@/lib/calendar";
import { loadMe } from "@/lib/home";
import { createAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// Google sends you back here after you say yes (or no).
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const back = (e?: string) => {
    const res = NextResponse.redirect(`${origin}/calendar/settings${e ? `?e=${e}` : "?ok=1"}`);
    res.cookies.delete({ name: "cohab-gcal-state", path: "/api/calendar" });
    return res;
  };
  const q = request.nextUrl.searchParams;
  if (q.get("error")) return back("declined");
  const state = request.cookies.get("cohab-gcal-state")?.value;
  if (!state || state !== q.get("state") || !q.get("code")) return back("expired");
  if (!calendarReady()) return back("setup");
  const { user, home } = await loadMe();
  if (!user || !home) return NextResponse.redirect(`${origin}/`);

  try {
    const t = await exchangeCode(q.get("code")!, `${origin}/api/calendar/callback`);
    if (!t.refresh_token) return back("norefresh");
    const email = emailFromIdToken(t.id_token);
    const db = createAdmin();
    const row = {
      home_id: home.id,
      user_id: user.id,
      google_email: email,
      refresh_sealed: seal(t.refresh_token),
      access_sealed: seal(t.access_token),
      access_expires: new Date(Date.now() + (t.expires_in - 30) * 1000).toISOString(),
      broken: false,
    };
    const { data: link, error } = await db.from("calendar_links").upsert(row, { onConflict: "user_id,google_email" }).select("*").single();
    if (error || !link) {
      console.error("calendar link save failed:", error?.message);
      return back("save");
    }
    await refreshSources(link as Link);
    return back();
  } catch (e) {
    console.error("calendar connect failed:", (e as Error).message);
    return back("google");
  }
}
