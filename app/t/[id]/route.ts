import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { loadMe } from "@/lib/home";
import { logChore } from "@/lib/log-chore";
import { createClient } from "@/lib/supabase/server";

// What an NFC tag does. The tag holds this short address; what it leads to is set in the
// floor plan editor, so it can change without rewriting the tag.
// A tag pointed at a chore logs it as done (with Undo on the next screen), unless the tag
// is set to just open it ("?open" on the target).
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const origin = new URL(request.url).origin;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.redirect(`${origin}/`);
  const supabase = await createClient();
  const { data } = await supabase.from("markers").select("target").eq("id", id).maybeSingle();
  // Not signed in (or not in this home): the sign-in screen.
  if (!data) return NextResponse.redirect(`${origin}/`);
  const target = data.target && /^\/[^\s]*$/.test(data.target) ? data.target : `/marker/${id}`;

  const chore = target.match(/^\/chore\/([0-9a-f-]{36})$/i);
  if (chore) {
    const { user, home, members } = await loadMe();
    if (user && home) {
      const r = await logChore(supabase, { userId: user.id, homeId: home.id, members, choreId: chore[1], fromTap: true });
      if (r) {
        revalidatePath("/", "layout");
        const q = new URLSearchParams({ c: r.c.id, d: r.doneId ?? "", o: String(r.opened), back: "/", tap: "1" });
        if (r.already) q.set("already", "1");
        if (r.took) q.set("took", String(r.took));
        if (r.timing) q.set("timing", "1");
        return NextResponse.redirect(`${origin}/done?${q}`);
      }
    }
  }
  return NextResponse.redirect(`${origin}${target.replace(/\?open$/, "")}`);
}
