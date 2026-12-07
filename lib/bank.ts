import { cache } from "react";
import { norm } from "./bank-sync";
import type { Bill, Cadence } from "./bills";
import { createClient } from "./supabase/server";

export type BankLink = { id: string; institution: string; last_sync: string | null; status: string; created_at: string };
export type Found = { id: string; name: string; norm: string; amount: number | null; varies: boolean; cadence: Cadence; next_due: string | null; last_date: string | null; seen: number; status: string };

const STALE: Record<string, number> = { weekly: 21, biweekly: 35, monthly: 70, every2months: 130, quarterly: 200, twiceyearly: 380, yearly: 740, once: 0 };

// The home's bank connection and what it found (shared: finances are merged).
export const loadBank = cache(async (homeId: string) => {
  const db = await createClient();
  const [{ data: links }, { data: found }] = await Promise.all([
    db.from("bank_links").select("id, institution, last_sync, status, created_at").eq("home_id", homeId).order("created_at"),
    db.from("bank_suggestions").select("id, name, norm, amount, varies, cadence, next_due, last_date, seen, status").eq("home_id", homeId).order("amount", { ascending: false }),
  ]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const fresh = (f: Found) => !f.last_date || (new Date(today).getTime() - new Date(f.last_date).getTime()) / 86400000 <= (STALE[f.cadence] ?? 70);
  const all = ((found ?? []) as Found[]).map((f) => ({ ...f, amount: f.amount == null ? null : Number(f.amount) }));
  return { links: (links ?? []) as BankLink[], waiting: all.filter((f) => f.status === "new" && fresh(f)), dismissed: all.filter((f) => f.status === "dismissed") };
});

// A bill that's probably the same thing (same first word), not yet tied to the bank.
export function lookalike(f: Found, bills: Bill[]) {
  const first = f.norm.split(" ")[0];
  if (!first || first.length < 3) return null;
  return bills.find((b) => !b.archived && !b.match_key && norm(b.name).split(" ")[0] === first) ?? null;
}
