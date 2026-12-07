import { cache } from "react";
import { createClient } from "./supabase/server";
import { todayKey, TZ } from "./time";
import type { Profile } from "./home";

export type Cadence = "weekly" | "biweekly" | "monthly" | "every2months" | "quarterly" | "twiceyearly" | "yearly" | "once";
export type Bill = {
  id: string;
  name: string;
  amount: number | null;
  varies: boolean;
  cadence: Cadence;
  next_due: string | null;
  autopay: boolean;
  pocket: string;
  category: string;
  payer: string | null;
  split: Record<string, number>;
  link: string;
  notes: string;
  remind_days: number;
  archived: boolean;
  match_key?: string | null;
  deadline?: string | null;
  deadline_note?: string;
  deadline_if_behind?: boolean;
  created_at?: string;
};
export type Payment = { id: string; bill_id: string; due: string; amount: number | null; paid_on: string; paid_by: string | null; auto: boolean; note: string; created_at: string; scheduled?: boolean };
export type Payday = "weekly" | "biweekly" | "semimonthly" | "monthly";
export type MoneyPrefs = { paydays: Record<string, Payday>; cushion: number };

export const CADENCES: { v: Cadence; label: string; perYear: number }[] = [
  { v: "monthly", label: "Every month", perYear: 12 },
  { v: "weekly", label: "Every week", perYear: 52 },
  { v: "biweekly", label: "Every 2 weeks", perYear: 26 },
  { v: "every2months", label: "Every 2 months", perYear: 6 },
  { v: "quarterly", label: "Every 3 months", perYear: 4 },
  { v: "twiceyearly", label: "Twice a year", perYear: 2 },
  { v: "yearly", label: "Once a year", perYear: 1 },
  { v: "once", label: "Just once", perYear: 0 },
];
export const PAYDAYS: { v: Payday; label: string; perYear: number }[] = [
  { v: "biweekly", label: "Every 2 weeks", perYear: 26 },
  { v: "weekly", label: "Every week", perYear: 52 },
  { v: "semimonthly", label: "Twice a month", perYear: 24 },
  { v: "monthly", label: "Once a month", perYear: 12 },
];
export const cadenceLabel = (c: Cadence) => CADENCES.find((x) => x.v === c)?.label ?? c;
export const perMonth = (b: Pick<Bill, "amount" | "cadence">) => ((b.amount ?? 0) * (CADENCES.find((x) => x.v === b.cadence)?.perYear ?? 0)) / 12;

export const money = (n: number | null | undefined, cents = true) =>
  n == null ? "—" : n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });

// Dates are plain days ("2026-12-15"); do the math at noon UTC so time zones never shift them.
const d = (s: string) => new Date(`${s}T12:00:00Z`);
const key = (x: Date) => x.toISOString().slice(0, 10);
export function nextDate(s: string, c: Cadence): string | null {
  const x = d(s);
  const addMonths = (n: number) => {
    const day = x.getUTCDate();
    const y = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + n, 1, 12));
    const last = new Date(Date.UTC(y.getUTCFullYear(), y.getUTCMonth() + 1, 0, 12)).getUTCDate();
    y.setUTCDate(Math.min(day, last));
    return key(y);
  };
  switch (c) {
    case "weekly":
      return key(new Date(x.getTime() + 7 * 86400000));
    case "biweekly":
      return key(new Date(x.getTime() + 14 * 86400000));
    case "monthly":
      return addMonths(1);
    case "every2months":
      return addMonths(2);
    case "quarterly":
      return addMonths(3);
    case "twiceyearly":
      return addMonths(6);
    case "yearly":
      return addMonths(12);
    default:
      return null;
  }
}
export const daysUntil = (s: string, today = todayKey()) => Math.round((d(s).getTime() - d(today).getTime()) / 86400000);

// "today", "tomorrow", "Friday", "Fri, Dec 19"; past dates said plainly, never "overdue".
export function dueLabel(s: string, today = todayKey()) {
  const n = daysUntil(s, today);
  const nice = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }).format(d(s));
  if (n === 0) return "Due today";
  if (n === 1) return "Due tomorrow";
  if (n > 1 && n < 7) return `Due ${new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" }).format(d(s))}`;
  if (n < 0) return `Was due ${nice}`;
  return `Due ${nice}`;
}
export const shortDate = (s: string) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(d(s));

// Who pays what share of a bill: one person, a custom split, or even.
export function shares(b: Pick<Bill, "payer" | "split">, members: Profile[]): Record<string, number> {
  if (b.payer && members.some((m) => m.id === b.payer)) return { [b.payer]: 1 };
  const custom = Object.entries(b.split ?? {}).filter(([id, p]) => members.some((m) => m.id === id) && Number(p) > 0);
  const total = custom.reduce((a, [, p]) => a + Number(p), 0);
  if (total > 0) return Object.fromEntries(custom.map(([id, p]) => [id, Number(p) / total]));
  return Object.fromEntries(members.map((m) => [m.id, 1 / Math.max(1, members.length)]));
}

// Every time a bill comes due between two days (inclusive), starting from its next due date.
export function occurrences(b: Pick<Bill, "next_due" | "cadence">, from: string, to: string) {
  const out: string[] = [];
  let x = b.next_due;
  let guard = 0;
  while (x && x <= to && guard++ < 60) {
    if (x >= from) out.push(x);
    x = nextDate(x, b.cadence);
  }
  return out;
}

export function monthBounds(today = todayKey()) {
  const [y, m] = today.split("-").map(Number);
  const first = `${y}-${String(m).padStart(2, "0")}-01`;
  const last = key(new Date(Date.UTC(y, m, 0, 12)));
  const name = new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "long" }).format(new Date());
  return { first, last, name };
}

export const loadBills = cache(async (homeId: string) => {
  const supabase = await createClient();
  await supabase.rpc("bills_catch_up", { p_home: homeId });
  const since = key(new Date(Date.now() - 400 * 86400000));
  const [{ data: bills }, { data: payments }, { data: prefs }] = await Promise.all([
    supabase.from("bills").select("*").eq("home_id", homeId).order("next_due", { nullsFirst: false }),
    supabase.from("bill_payments").select("*").eq("home_id", homeId).gte("due", since).order("due", { ascending: false }),
    supabase.from("money_prefs").select("paydays, cushion").eq("home_id", homeId).maybeSingle(),
  ]);
  const norm = (b: Bill): Bill => ({ ...b, amount: b.amount == null ? null : Number(b.amount), split: b.split ?? {} });
  return {
    bills: ((bills ?? []) as Bill[]).map(norm),
    payments: ((payments ?? []) as Payment[]).map((p) => ({ ...p, amount: p.amount == null ? null : Number(p.amount) })),
    prefs: (prefs ?? { paydays: {}, cushion: 10 }) as MoneyPrefs,
  };
});

// Due dates that have come and gone without a payment (the bill's next due date is always the
// oldest one still open).
export const owedDates = (b: Pick<Bill, "next_due" | "cadence">, today = todayKey()) => (b.next_due && b.next_due <= today ? occurrences(b, b.next_due, today) : []);

// A payment set up to go out later counts as scheduled until its day comes.
export const isScheduled = (p: Pick<Payment, "scheduled" | "paid_on">, today = todayKey()) => Boolean(p.scheduled && p.paid_on > today);

export type MonthCell = { key: string; label: string; due: string; state: "paid" | "scheduled" | "owed" | "upcoming" | "untracked"; payment?: Payment };

// Month by month for a monthly bill: a few months back and one ahead.
export function monthGrid(b: Bill, payments: Payment[], today = todayKey(), back = 6, ahead = 1): MonthCell[] {
  if (b.cadence !== "monthly" || !b.next_due) return [];
  const day = Number(b.next_due.slice(8, 10));
  const [ty, tm] = today.split("-").map(Number);
  const started = (b.created_at ?? "").slice(0, 7);
  const cells: MonthCell[] = [];
  for (let i = -back; i <= ahead; i++) {
    const first = new Date(Date.UTC(ty, tm - 1 + i, 1, 12));
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0, 12)).getUTCDate();
    const due = key(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(day, last), 12)));
    const k = due.slice(0, 7);
    const label = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short" }).format(first);
    const payment = payments.find((p) => p.bill_id === b.id && p.due.slice(0, 7) === k);
    let state: MonthCell["state"];
    if (payment) state = isScheduled(payment, today) ? "scheduled" : "paid";
    else if (due >= b.next_due) state = due <= today ? "owed" : "upcoming";
    else state = started && k >= started ? "paid" : "untracked";
    cells.push({ key: k, label, due, state, payment });
  }
  // Don't open with a row of blanks before tracking started.
  while (cells.length > 4 && cells[0].state === "untracked") cells.shift();
  return cells;
}
