import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { loadMe } from "@/lib/home";
import { logChore } from "@/lib/log-chore";
import { createClient } from "@/lib/supabase/server";

// A chore's own NFC address, for tags that don't belong on the floor plan (a tank at work,
// the car). Tapping logs the chore, then shows Done with Undo.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const origin = new URL(request.url).origin;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.redirect(`${origin}/`);
  const { user, home, members } = await loadMe();
  if (!user || !home) return NextResponse.redirect(`${origin}/`);
  const r = await logChore(await createClient(), { userId: user.id, homeId: home.id, members, choreId: id, fromTap: true });
  if (!r) return NextResponse.redirect(`${origin}/`);
  revalidatePath("/", "layout");
  const q = new URLSearchParams({ c: r.c.id, d: r.doneId ?? "", o: String(r.opened), back: "/", tap: "1" });
  if (r.already) q.set("already", "1");
  if (r.took) q.set("took", String(r.took));
  if (r.timing) q.set("timing", "1");
  return NextResponse.redirect(`${origin}/done?${q}`);
}
