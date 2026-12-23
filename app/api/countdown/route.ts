import { NextResponse, type NextRequest } from "next/server";
import { adminConfigured, createAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// For the CoHab Android app, right after a tag tap: did that tap just start a countdown?
// The app has no sign-in of its own, so the tag's own id (long and unguessable, only on the
// sticker) is the key, and the answer is only the label and the end time.
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const kind = q.get("kind");
  const id = q.get("id") ?? "";
  const none = NextResponse.json({ countdown: null });
  if (!adminConfigured || !/^[0-9a-f-]{36}$/i.test(id)) return none;
  const db = createAdmin();
  let choreId: string | null = null;
  if (kind === "tap") choreId = id;
  else if (kind === "tag") choreId = (await db.from("tags").select("chore_id").eq("id", id).maybeSingle()).data?.chore_id ?? null;
  else if (kind === "t") {
    const target = (await db.from("markers").select("target").eq("id", id).maybeSingle()).data?.target ?? "";
    choreId = target.match(/^\/chore\/([0-9a-f-]{36})$/i)?.[1] ?? null;
  }
  if (!choreId) return none;
  const since = new Date(Date.now() - 3 * 60_000).toISOString();
  const { data } = await db
    .from("countdowns")
    .select("id, label, ends_at, chores:then_chore_id(name)")
    .eq("chore_id", choreId)
    .is("cleared_at", null)
    .gte("started_at", since)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return none;
  const next = (data.chores as unknown as { name: string } | null)?.name ?? null;
  return NextResponse.json({ countdown: { id: data.id, label: data.label, ends_at: data.ends_at, next } }, { headers: { "Cache-Control": "no-store" } });
}
