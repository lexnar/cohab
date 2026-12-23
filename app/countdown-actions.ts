"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { countdownPush } from "@/lib/countdown-push";
import { loadMe } from "@/lib/home";
import { createClient } from "@/lib/supabase/server";

async function me() {
  const { user, home } = await loadMe();
  if (!user || !home) redirect("/");
  return { user, home, supabase: await createClient() };
}
const done = () => revalidatePath("/", "layout");

// Finished early, or "got it" after it ran out.
export async function clearCountdown(id: string) {
  const { home, supabase } = await me();
  await supabase.from("countdowns").update({ cleared_at: new Date().toISOString() }).eq("id", id).eq("home_id", home.id);
  after(() => countdownPush(id, "close"));
  done();
}

// A longer or shorter load this time.
export async function nudgeCountdown(id: string, minutes: number, back: string) {
  const { home, supabase } = await me();
  const { data: c } = await supabase.from("countdowns").select("ends_at").eq("id", id).eq("home_id", home.id).maybeSingle();
  if (c) {
    const ends = new Date(Math.max(Date.now() + 60_000, Date.parse(c.ends_at) + minutes * 60_000)).toISOString();
    await supabase.from("countdowns").update({ ends_at: ends, notified_at: null }).eq("id", id);
    after(() => countdownPush(id, "start"));
    done();
  }
  redirect(back.startsWith("/") ? back : "/");
}

// On a chore's page: does logging it start a countdown, and what comes next?
export async function setChoreTimer(choreId: string, form: FormData) {
  const { home, supabase } = await me();
  const minutes = Math.round(Number(form.get("minutes") ?? 0));
  const next = String(form.get("then") ?? "");
  const patch = {
    timer_minutes: minutes >= 1 && minutes <= 600 ? minutes : null,
    timer_label: String(form.get("label") ?? "").trim().slice(0, 40),
    then_chore_id: /^[0-9a-f-]{36}$/i.test(next) && next !== choreId ? next : null,
  };
  const { error } = await supabase.from("chores").update(patch).eq("id", choreId).eq("home_id", home.id);
  done();
  redirect(`/chore/${choreId}?${error ? "e=timer" : "saved=1"}`);
}
