import { createClient } from "@supabase/supabase-js";
import { sendAll } from "@/lib/push";
import { supabaseKey, supabaseUrl } from "@/lib/supabase/env";

// Called every 15 minutes by the Supabase scheduler. The database decides what's due (and
// checks the secret); this just does the sending, which needs the push keys.
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const secret = request.headers.get("x-cohab-cron");
  if (!secret) return Response.json({ error: "missing secret" }, { status: 401 });
  const db = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } });
  // ?timers=1: a countdown ran out (checked every minute). Otherwise the 15-minute reminders.
  const timers = new URL(request.url).searchParams.get("timers") === "1";
  const { data, error } = await db.rpc(timers ? "timers_due" : "push_due", { p_secret: secret });
  if (error) return Response.json({ error: "not allowed" }, { status: 401 });
  const rows = (data ?? []) as { endpoint: string; p256dh: string; auth: string; title: string; body: string; url: string; tag: string }[];
  const { sent, gone } = await sendAll(rows.map((r) => ({ target: r, payload: { title: r.title, body: r.body, url: r.url, tag: r.tag } })));
  for (const endpoint of new Set(gone)) await db.rpc("push_forget", { p_endpoint: endpoint, p_secret: secret });
  return Response.json({ due: rows.length, sent, forgotten: gone.length });
}
