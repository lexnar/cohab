import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { loadMe } from "@/lib/home";
import { logChore } from "@/lib/log-chore";
import { createClient } from "@/lib/supabase/server";

// A tag set up in place. Blank: ask what happens here. Set up: log that chore (Undo after).
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const origin = new URL(request.url).origin;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.redirect(`${origin}/`);
  const { user, home, members } = await loadMe();
  if (!user || !home) return NextResponse.redirect(`${origin}/`);
  const supabase = await createClient();
  const { data: tag } = await supabase.from("tags").select("id, home_id, chore_id").eq("id", id).maybeSingle();

  // A tag this home hasn't seen (written ahead of time, or by the other person's phone before
  // it synced): claim it as blank so setup can start right here.
  if (!tag) {
    const { error } = await supabase.from("tags").insert({ id, home_id: home.id, created_by: user.id });
    if (error) return NextResponse.redirect(`${origin}/`);
    return NextResponse.redirect(`${origin}/tag/${id}/setup`);
  }
  if (!tag.chore_id) return NextResponse.redirect(`${origin}/tag/${id}/setup`);

  const r = await logChore(supabase, { userId: user.id, homeId: home.id, members, choreId: tag.chore_id, fromTap: true });
  if (!r) return NextResponse.redirect(`${origin}/tag/${id}/setup`);
  revalidatePath("/", "layout");
  const q = new URLSearchParams({ c: r.c.id, d: r.doneId ?? "", o: String(r.opened), back: "/", tap: "1", tag: id });
  if (r.already) q.set("already", "1");
  if (r.took) q.set("took", String(r.took));
  if (r.timing) q.set("timing", "1");
  return NextResponse.redirect(`${origin}/done?${q}`);
}
