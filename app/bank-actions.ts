"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { syncLink, type Link } from "@/lib/bank-sync";
import { loadMe } from "@/lib/home";
import { plaid, plaidConfigured, PlaidError, seal, unseal } from "@/lib/plaid";
import { createClient } from "@/lib/supabase/server";

async function who() {
  const { user, home } = await loadMe();
  if (!user || !home) redirect("/");
  return { db: await createClient(), userId: user.id, homeId: home.id };
}
const say = (e: unknown) => (e instanceof PlaidError ? e.message : "The bank connection didn't answer. Try again in a minute.");

// Step 1: a one-time token that opens Plaid's own sign-in window.
export async function startBankLink(): Promise<{ token?: string; error?: string }> {
  if (!plaidConfigured) return { error: "The Plaid keys aren't in Vercel yet." };
  const { userId } = await who();
  try {
    const r = await plaid<{ link_token: string }>("/link/token/create", {
      user: { client_user_id: userId },
      client_name: "CoHab",
      products: ["transactions"],
      transactions: { days_requested: 365 },
      country_codes: ["US"],
      language: "en",
      ...(process.env.PLAID_REDIRECT_URI ? { redirect_uri: process.env.PLAID_REDIRECT_URI } : {}),
    });
    return { token: r.link_token };
  } catch (e) {
    return { error: say(e) };
  }
}

// Step 2: Plaid hands back a temporary token; swap it for the lasting one and keep it sealed.
export async function finishBankLink(publicToken: string, institution: string): Promise<{ ok?: boolean; error?: string }> {
  const { db, userId, homeId } = await who();
  try {
    const r = await plaid<{ access_token: string; item_id: string }>("/item/public_token/exchange", { public_token: publicToken });
    const { data, error } = await db
      .from("bank_links")
      .upsert({ home_id: homeId, user_id: userId, item_id: r.item_id, institution: institution.slice(0, 60), token_enc: seal(r.access_token), status: "ok" }, { onConflict: "item_id" })
      .select("id, home_id, user_id, token_enc, cursor, last_sync")
      .single();
    if (error || !data) return { error: "Connected, but CoHab couldn't save it. Try again." };
    await syncLink(db, data as Link).catch(() => null); // history may still be on its way
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return { error: say(e) };
  }
}

// Called quietly when either of you opens the app; only does anything once an hour (or when asked).
export async function syncBanks(force = false): Promise<{ changed: boolean; waiting?: boolean; error?: string }> {
  if (!plaidConfigured) return { changed: false };
  const { db, homeId } = await who();
  const { data: links } = await db.from("bank_links").select("id, home_id, user_id, token_enc, cursor, last_sync").eq("home_id", homeId);
  let changed = false;
  let waiting = false;
  for (const l of (links ?? []) as Link[]) {
    if (!force && l.last_sync && Date.now() - new Date(l.last_sync).getTime() < 3600 * 1000) continue;
    try {
      const r = await syncLink(db, l);
      changed = true;
      waiting ||= !r.ready;
    } catch (e) {
      return { changed, error: say(e) };
    }
  }
  if (changed) revalidatePath("/", "layout");
  return { changed, waiting };
}

// A found charge becomes a shared bill, tied to the charge so it marks itself paid.
export async function addFromBank(id: string, back: string) {
  const { db, userId, homeId } = await who();
  const { data: s } = await db.from("bank_suggestions").select("*").eq("id", id).maybeSingle();
  if (s && s.status === "new") {
    const { data: bill } = await db
      .from("bills")
      .insert({ home_id: homeId, created_by: userId, name: s.name.slice(0, 60), amount: s.amount, varies: s.varies, cadence: s.cadence, next_due: s.next_due, autopay: true, pocket: "", category: "", match_link: s.link_id, match_key: s.key, match_norm: s.norm })
      .select("id")
      .single();
    await db.from("bank_suggestions").update({ status: "added", bill_id: bill?.id ?? null }).eq("id", id);
  }
  revalidatePath("/", "layout");
  redirect(back);
}

// "That's my GEICO bill": tie a found charge to a bill that's already there.
export async function tieToBill(id: string, billId: string, back: string) {
  const { db } = await who();
  const { data: s } = await db.from("bank_suggestions").select("*").eq("id", id).maybeSingle();
  if (s) {
    await db.from("bills").update({ match_link: s.link_id, match_key: s.key, match_norm: s.norm }).eq("id", billId);
    await db.from("bank_suggestions").update({ status: "added", bill_id: billId }).eq("id", id);
  }
  revalidatePath("/", "layout");
  redirect(back);
}

export async function dismissFromBank(id: string, back: string) {
  const { db } = await who();
  await db.from("bank_suggestions").update({ status: "dismissed" }).eq("id", id);
  revalidatePath("/", "layout");
  redirect(back);
}

export async function restoreFromBank(id: string, back: string) {
  const { db } = await who();
  await db.from("bank_suggestions").update({ status: "new" }).eq("id", id).eq("status", "dismissed");
  revalidatePath("/", "layout");
  redirect(back);
}

export async function disconnectBank(id: string) {
  const { db } = await who();
  const { data: l } = await db.from("bank_links").select("token_enc").eq("id", id).maybeSingle();
  if (l) {
    await plaid("/item/remove", { access_token: unseal(l.token_enc) }).catch(() => null);
    await db.from("bank_links").delete().eq("id", id);
  }
  revalidatePath("/", "layout");
  redirect("/bills/bank");
}
