import type { createClient } from "./supabase/server";
import { nextDate, type Cadence } from "./bills";
import { plaid, PlaidError, unseal, type PlaidTxn, type Stream, type SyncResponse } from "./plaid";

type Db = Awaited<ReturnType<typeof createClient>>;
export type Link = { id: string; home_id: string; user_id: string; token_enc: string; cursor: string | null; last_sync: string | null };

// "SQ *GEICO AUTO 0123" and "Geico" become "geico auto"; good enough to tell charges apart.
export function norm(s: string) {
  return s
    .toLowerCase()
    .replace(/^(sq|tst|pp|sp|py|paypal)\s*\*\s*/i, "")
    .replace(/[0-9#*]+/g, " ")
    .replace(/\b(inc|llc|com|www|co|corp|ach|pmt|payment|debit|purchase|pos|recurring|autopay|bill)\b/g, " ")
    .replace(/[^a-z& ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .slice(0, 3)
    .join(" ");
}
// A readable name: the merchant as the bank names it, or the raw description tidied up.
const display = (merchant: string | null | undefined, raw: string) => {
  if (merchant?.trim()) return merchant.trim();
  return raw
    .replace(/^(sq|tst|pp|sp|py)\s*\*\s*/i, "")
    .replace(/[#*]+/g, " ")
    .replace(/\b\d{3,}\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .replace(/\b([a-z])/g, (c) => c.toUpperCase());
};
const days = (a: string, b: string) => Math.round((new Date(`${a}T12:00:00Z`).getTime() - new Date(`${b}T12:00:00Z`).getTime()) / 86400000);
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0;
};

const FREQ: Record<string, Cadence> = { WEEKLY: "weekly", BIWEEKLY: "biweekly", SEMI_MONTHLY: "biweekly", MONTHLY: "monthly", ANNUALLY: "yearly" };
function cadenceFromGap(gap: number): Cadence | null {
  if (gap >= 5 && gap <= 9) return "weekly";
  if (gap >= 12 && gap <= 17) return "biweekly";
  if (gap >= 25 && gap <= 36) return "monthly";
  if (gap >= 54 && gap <= 70) return "every2months";
  if (gap >= 84 && gap <= 100) return "quarterly";
  if (gap >= 170 && gap <= 200) return "twiceyearly";
  if (gap >= 345 && gap <= 385) return "yearly";
  return null;
}
const MAX_GAP: Record<Cadence, number> = { weekly: 7, biweekly: 14, monthly: 31, every2months: 61, quarterly: 92, twiceyearly: 183, yearly: 366, once: 0 };

type Suggestion = { key: string; norm: string; name: string; amount: number; varies: boolean; cadence: Cadence; next_due: string | null; last_date: string; seen: number };

// Recurring charges found by looking at the history ourselves (used when Plaid's own
// recurring detection isn't available on the plan).
export function detect(txns: { date: string; amount: number; name: string; merchant: string; pending: boolean }[]): Suggestion[] {
  const groups = new Map<string, typeof txns>();
  for (const t of txns) {
    if (t.pending || t.amount <= 0) continue;
    const k = norm(t.merchant || t.name);
    if (!k) continue;
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  const out: Suggestion[] = [];
  const now = today();
  for (const [k, list] of groups) {
    const ts = [...list].sort((a, b) => (a.date < b.date ? -1 : 1));
    if (ts.length < 2) continue;
    const gaps = ts.slice(1).map((t, i) => days(t.date, ts[i].date)).filter((g) => g > 2);
    if (!gaps.length) continue;
    const gap = median(gaps);
    const cadence = cadenceFromGap(gap);
    if (!cadence) continue;
    if (["weekly", "biweekly", "monthly"].includes(cadence) && ts.length < 3) continue;
    const regular = gaps.filter((g) => Math.abs(g - gap) <= gap * 0.4).length / gaps.length;
    if (regular < 0.6) continue;
    const amounts = ts.map((t) => t.amount);
    const amt = median(amounts);
    if (Math.max(...amounts) > amt * 1.6 || Math.min(...amounts) < amt * 0.6) continue; // shopping, not a bill
    const last = ts[ts.length - 1];
    if (days(now, last.date) > MAX_GAP[cadence] * 2 + 7) continue; // stopped
    out.push({
      key: `name:${k}`,
      norm: k,
      name: display(last.merchant, last.name),
      amount: Math.round(last.amount * 100) / 100,
      varies: Math.max(...amounts) - Math.min(...amounts) > 0.5,
      cadence,
      next_due: nextDate(last.date, cadence),
      last_date: last.date,
      seen: ts.length,
    });
  }
  return out;
}

// Pull new transactions, refresh what looks recurring, and mark tied bills paid.
export async function syncLink(db: Db, link: Link) {
  const access_token = unseal(link.token_enc);
  let cursor = link.cursor ?? undefined;
  const added: PlaidTxn[] = [];
  const removed: string[] = [];
  let ready = true;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      let c = cursor;
      for (let page = 0; page < 20; page++) {
        const r = await plaid<SyncResponse>("/transactions/sync", { access_token, cursor: c, count: 500 });
        added.push(...r.added, ...r.modified);
        removed.push(...r.removed.map((x) => x.transaction_id));
        c = r.next_cursor;
        if (r.transactions_update_status === "NOT_STARTED" || r.transactions_update_status === "INITIAL_UPDATE_COMPLETE") ready = false;
        if (!r.has_more) break;
      }
      cursor = c;
      break;
    } catch (e) {
      if (e instanceof PlaidError && e.code === "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION" && attempt === 0) {
        added.length = 0;
        removed.length = 0;
        continue;
      }
      if (e instanceof PlaidError && e.code === "PRODUCT_NOT_READY") return { ready: false, found: 0, paid: 0 };
      if (e instanceof PlaidError && e.code === "ITEM_LOGIN_REQUIRED") {
        await db.from("bank_links").update({ status: "relogin" }).eq("id", link.id);
      }
      throw e;
    }
  }

  if (added.length) {
    const rows = added.map((t) => ({ id: t.transaction_id, link_id: link.id, user_id: link.user_id, date: t.date, amount: t.amount, name: t.name ?? "", merchant: t.merchant_name ?? "", pending: t.pending }));
    const full = rows.map((r, i) => ({ ...r, home_id: link.home_id, category: added[i].personal_finance_category?.primary ?? "" }));
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await db.from("bank_txns").upsert(full.slice(i, i + 500));
      if (error) await db.from("bank_txns").upsert(rows.slice(i, i + 500)); // before 0011 ran
    }
  }
  if (removed.length) await db.from("bank_txns").delete().in("id", removed);
  const since = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
  await db.from("bank_txns").delete().eq("link_id", link.id).lt("date", since);

  // What's recurring: Plaid's own detection if the plan has it, otherwise ours.
  let suggestions: Suggestion[] = [];
  try {
    const r = await plaid<{ outflow_streams: Stream[] }>("/transactions/recurring/get", { access_token });
    for (const s of r.outflow_streams) {
      const cadence = FREQ[s.frequency];
      if (!cadence || !s.is_active || s.status === "TOMBSTONED") continue;
      const label = s.merchant_name || s.description;
      suggestions.push({
        key: `stream:${s.stream_id}`,
        norm: norm(label),
        name: display(s.merchant_name, s.description),
        amount: Math.round(Math.abs(s.last_amount.amount) * 100) / 100,
        varies: Math.abs(Math.abs(s.last_amount.amount) - Math.abs(s.average_amount.amount)) > 0.5,
        cadence,
        next_due: s.predicted_next_date || nextDate(s.last_date, cadence),
        last_date: s.last_date,
        seen: s.transaction_ids.length,
      });
      if (s.transaction_ids.length) await db.from("bank_txns").update({ stream: s.stream_id }).in("id", s.transaction_ids);
    }
  } catch {
    const { data } = await db.from("bank_txns").select("date, amount, name, merchant, pending").eq("link_id", link.id);
    suggestions = detect((data ?? []).map((t) => ({ ...t, amount: Number(t.amount) })));
  }
  if (suggestions.length) {
    await db.from("bank_suggestions").upsert(
      suggestions.map((s) => ({ ...s, home_id: link.home_id, user_id: link.user_id, link_id: link.id, updated_at: new Date().toISOString() })),
      { onConflict: "link_id,key" },
    );
  }

  const paid = await matchPayments(db, link);
  await db.from("bank_links").update({ cursor, last_sync: new Date().toISOString(), status: "ok" }).eq("id", link.id);
  return { ready, found: suggestions.length, paid };
}

// A charge that belongs to a tied bill, within a week of when it was due, counts as paid.
export async function matchPayments(db: Db, link: Link) {
  const { data: bills } = await db.from("bills").select("id, home_id, amount, varies, cadence, next_due, match_key, match_norm").eq("match_link", link.id).eq("archived", false);
  if (!bills?.length) return 0;
  const since = new Date(Date.now() - 75 * 86400000).toISOString().slice(0, 10);
  const { data: txns } = await db.from("bank_txns").select("id, date, amount, name, merchant, stream").eq("link_id", link.id).eq("pending", false).gt("amount", 0).gte("date", since).order("date");
  let n = 0;
  for (const b of bills) {
    const mine = (txns ?? []).filter((t) => (b.match_key?.startsWith("stream:") && t.stream === b.match_key.slice(7)) || (b.match_norm && norm(t.merchant || t.name) === b.match_norm));
    const { data: pays } = await db.from("bill_payments").select("id, due, paid_on, note").eq("bill_id", b.id).gte("due", since);
    let next: string | null = b.next_due;
    for (const t of mine) {
      if ((pays ?? []).some((p) => p.note.includes(`[${t.id.slice(-6)}]`))) continue;
      const amt = Number(t.amount);
      // One charge can cover two or three months at once (a double payment).
      const k = b.amount && Number(b.amount) > 0 ? Math.round(amt / Number(b.amount)) : 1;
      const times = k >= 2 && k <= 3 && Math.abs(amt - k * Number(b.amount)) <= Math.max(1, amt * 0.02) ? k : 1;
      const each = Math.round((amt / times) * 100) / 100;
      const note = `From the bank [${t.id.slice(-6)}]`;
      let left = times;
      // Payments already logged (autopay on the day, or scheduled by hand) get the real details.
      for (const p of pays ?? []) {
        if (!left) break;
        if (p.note.startsWith("From the bank")) continue;
        if (Math.abs(days(p.paid_on, t.date)) > 7 && Math.abs(days(p.due, t.date)) > 7) continue;
        await db.from("bill_payments").update({ amount: each, paid_on: t.date, note }).eq("id", p.id);
        p.note = note;
        left--;
        n++;
      }
      // The rest pays the oldest open months. While a bill is behind, a late charge still counts.
      while (left && next && days(t.date, next) >= -7) {
        const { error } = await db.from("bill_payments").insert({ home_id: b.home_id, bill_id: b.id, due: next, amount: each, paid_on: t.date, auto: true, note });
        if (error) break;
        (pays ?? []).push({ id: "", due: next, paid_on: t.date, note });
        next = nextDate(next, b.cadence as Cadence);
        left--;
        n++;
      }
    }
    if (next !== b.next_due) await db.from("bills").update({ next_due: next, archived: next == null }).eq("id", b.id);
  }
  return n;
}
