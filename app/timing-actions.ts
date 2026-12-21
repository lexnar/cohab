"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { loadMe } from "@/lib/home";
import { safeNext } from "@/lib/safe";
import { createClient } from "@/lib/supabase/server";

async function mine(completionId: string) {
  const { user } = await loadMe();
  if (!user) redirect("/");
  const supabase = await createClient();
  const { data } = await supabase.from("completions").select("id, chore_id, timer_started_at").eq("id", completionId).eq("user_id", user.id).maybeSingle();
  return { supabase, row: data as { id: string; chore_id: string; timer_started_at: string | null } | null };
}

const done = () => revalidatePath("/", "layout");

// "It took about 15 minutes", picked after the fact.
export async function setMinutes(completionId: string, minutes: number, back: string) {
  const { supabase, row } = await mine(completionId);
  if (row && minutes > 0 && minutes <= 1440) {
    await supabase.from("completions").update({ minutes, timer_started_at: null }).eq("id", row.id);
    done();
  }
  redirect(`${safeNext(back)}${safeNext(back).includes("?") ? "&" : "?"}took=${minutes}`);
}

// Just starting: time it. It stays logged as done; the time fills in when it's stopped.
export async function startTimer(completionId: string, back: string) {
  const { supabase, row } = await mine(completionId);
  if (row) {
    await supabase.from("completions").update({ timer_started_at: new Date().toISOString(), minutes: null }).eq("id", row.id);
    done();
  }
  redirect(safeNext(back));
}

export async function stopTimer(completionId: string) {
  const { supabase, row } = await mine(completionId);
  if (!row?.timer_started_at) redirect("/");
  const minutes = stoppedMinutes(row.timer_started_at);
  await supabase.from("completions").update({ minutes, timer_started_at: null, done_at: new Date().toISOString() }).eq("id", row.id);
  done();
  redirect(`/done?c=${row.chore_id}&d=${row.id}&took=${minutes}&back=%2F`);
}

// Forgot it was running: keep the chore logged, drop the timing.
export async function forgetTimer(completionId: string) {
  const { supabase, row } = await mine(completionId);
  if (row) {
    await supabase.from("completions").update({ timer_started_at: null }).eq("id", row.id);
    done();
  }
}

function stoppedMinutes(startedAt: string) {
  return Math.max(1, Math.min(1440, Math.round((Date.now() - Date.parse(startedAt)) / 6000) / 10));
}

// One-tap "use what we've learned" on a chore's page.
export async function applyLearnedSize(choreId: string, level: number) {
  const { user } = await loadMe();
  if (!user || level < 1 || level > 4) return;
  const supabase = await createClient();
  await supabase.from("chores").update({ level }).eq("id", choreId);
  done();
}

export async function applyLearnedEvery(choreId: string, days: number) {
  const { user } = await loadMe();
  if (!user || days < 1 || days > 365) return;
  const supabase = await createClient();
  await supabase.from("chores").update({ every_days: Math.round(days) }).eq("id", choreId);
  done();
}
