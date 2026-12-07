import Link from "next/link";
import { redirect } from "next/navigation";
import { BankSync } from "@/components/bank";
import { BankMark } from "@/components/bank-brand";
import { Back, Shell } from "@/components/shell";
import { loadBank } from "@/lib/bank";
import { money } from "@/lib/bills";
import { loadMe } from "@/lib/home";
import { createClient } from "@/lib/supabase/server";
import { todayKey } from "@/lib/time";

export const metadata = { title: "Transactions · CoHab" };

const CATEGORY: Record<string, string> = {
  INCOME: "Income",
  TRANSFER_IN: "Moved in",
  TRANSFER_OUT: "Moved out",
  LOAN_PAYMENTS: "Loans & mortgage",
  BANK_FEES: "Bank fees",
  ENTERTAINMENT: "Entertainment",
  FOOD_AND_DRINK: "Food & drink",
  GENERAL_MERCHANDISE: "Shopping",
  HOME_IMPROVEMENT: "Home",
  MEDICAL: "Medical",
  PERSONAL_CARE: "Personal care",
  GENERAL_SERVICES: "Services",
  GOVERNMENT_AND_NON_PROFIT: "Government & giving",
  TRANSPORTATION: "Getting around",
  TRAVEL: "Travel",
  RENT_AND_UTILITIES: "Rent & utilities",
};
const catLabel = (c: string) => CATEGORY[c] ?? (c ? c.toLowerCase().replace(/_/g, " ").replace(/^./, (x) => x.toUpperCase()) : "Other");
// "MINDFUL SOUL CENTER 0042" reads as "Mindful Soul Center".
const tidy = (t: { merchant: string; name: string }) => {
  if (t.merchant) return t.merchant;
  const n = t.name.replace(/[#*]+/g, " ").replace(/\b\d{3,}\b/g, " ").replace(/\s+/g, " ").trim();
  return n === n.toUpperCase() ? n.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase()) : n;
};
const isMove = (c: string) => c === "TRANSFER_IN" || c === "TRANSFER_OUT";
type Txn = { id: string; date: string; amount: number; name: string; merchant: string; pending: boolean; category?: string };

function monthOf(m: string | undefined) {
  const ok = m && /^\d{4}-\d{2}$/.test(m) ? m : todayKey().slice(0, 7);
  const [y, mo] = ok.split("-").map(Number);
  const first = `${ok}-01`;
  const last = new Date(Date.UTC(y, mo, 0, 12)).toISOString().slice(0, 10);
  const shift = (n: number) => new Date(Date.UTC(y, mo - 1 + n, 1, 12)).toISOString().slice(0, 7);
  const name = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(`${first}T12:00:00Z`));
  return { m: ok, first, last, prev: shift(-1), next: shift(1), name };
}

export default async function TransactionsPage({ searchParams }: { searchParams: Promise<{ m?: string; q?: string; f?: string }> }) {
  const sp = await searchParams;
  const { user, home } = await loadMe();
  if (!user || !home) redirect("/");
  const { links } = await loadBank(home.id);
  if (!links.length) redirect("/bills/bank");
  const { m, first, last, prev, next, name } = monthOf(sp.m);
  const q = (sp.q ?? "").trim().slice(0, 60);
  const f = ["out", "in", "bills"].includes(sp.f ?? "") ? sp.f! : "all";
  const db = await createClient();
  const [{ data: txData }, { data: pays }, { data: bills }] = await Promise.all([
    db.from("bank_txns").select("*").in("link_id", links.map((l) => l.id)).gte("date", first).lte("date", last).order("date", { ascending: false }),
    db.from("bill_payments").select("bill_id, note").eq("home_id", home.id).like("note", "From the bank%"),
    db.from("bills").select("id, name").eq("home_id", home.id),
  ]);
  const all = ((txData ?? []) as Txn[]).map((t) => ({ ...t, amount: Number(t.amount), category: t.category ?? "" }));
  const billName = new Map((bills ?? []).map((b) => [b.id, b.name as string]));
  const paidBill = new Map<string, string>();
  for (const p of pays ?? []) {
    const tag = /\[([^\]]+)\]/.exec(p.note)?.[1];
    if (tag) paidBill.set(tag, billName.get(p.bill_id) ?? "a bill");
  }
  const billOf = (t: Txn) => paidBill.get(t.id.slice(-6));

  const out = all.filter((t) => t.amount > 0 && !isMove(t.category ?? ""));
  const inn = all.filter((t) => t.amount < 0 && !isMove(t.category ?? ""));
  const moved = all.filter((t) => isMove(t.category ?? ""));
  const sum = (xs: Txn[]) => xs.reduce((a, t) => a + Math.abs(t.amount), 0);
  const byCat = new Map<string, number>();
  for (const t of out) byCat.set(t.category ?? "", (byCat.get(t.category ?? "") ?? 0) + t.amount);
  const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
  const top = cats[0]?.[1] ?? 1;

  const needle = q.toLowerCase();
  const shown = all.filter((t) => {
    if (needle && !`${t.merchant} ${t.name}`.toLowerCase().includes(needle)) return false;
    if (f === "out") return t.amount > 0;
    if (f === "in") return t.amount < 0;
    if (f === "bills") return Boolean(billOf(t));
    return true;
  });
  const days = new Map<string, Txn[]>();
  for (const t of shown) days.set(t.date, [...(days.get(t.date) ?? []), t]);
  const dayName = (d: string) => (d === todayKey() ? "Today" : new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }).format(new Date(`${d}T12:00:00Z`)));
  const href = (o: Partial<{ m: string; q: string; f: string }>) => {
    const p = new URLSearchParams({ m, ...(q ? { q } : {}), ...(f !== "all" ? { f } : {}), ...o });
    for (const [k, v] of [...p.entries()]) if (!v || (k === "f" && v === "all")) p.delete(k);
    return `/bills/transactions?${p}`;
  };

  return (
    <Shell active="bills" wide>
      <Back href="/bills" label="Bills" />
      <div className="row between wrap">
        <h1>Transactions</h1>
        <span className="row wrap small muted" style={{ gap: 8 }}>
          <BankMark name={links[0].institution || "Bank"} height={14} /> <BankSync auto={false} />
        </span>
      </div>

      <div className="row between" style={{ alignItems: "center" }}>
        <Link href={href({ m: prev })} className="btn small" aria-label="Previous month">
          ‹
        </Link>
        <strong>{name}</strong>
        {m < todayKey().slice(0, 7) ? (
          <Link href={href({ m: next })} className="btn small" aria-label="Next month">
            ›
          </Link>
        ) : (
          <span style={{ width: 44 }} />
        )}
      </div>

      <div className="split">
        <div className="stack">
          <form className="row wrap" action="/bills/transactions" style={{ gap: 8 }}>
            <input type="hidden" name="m" value={m} />
            {f !== "all" && <input type="hidden" name="f" value={f} />}
            <input name="q" className="field" defaultValue={q} placeholder="Search" aria-label="Search transactions" style={{ flex: "1 1 160px" }} />
            <button className="btn small" type="submit">
              Search
            </button>
          </form>
          <div className="chips">
            {[
              ["all", "Everything"],
              ["out", "Money out"],
              ["in", "Money in"],
              ["bills", "Bills"],
            ].map(([v, l]) => (
              <Link key={v} href={href({ f: v })} className="chip" aria-current={f === v ? "true" : undefined} style={f === v ? { background: "var(--accent)", color: "var(--accent-ink)", borderColor: "var(--accent)" } : undefined}>
                {l}
              </Link>
            ))}
          </div>

          <section className="card stack">
            {shown.length === 0 ? (
              <p className="muted">{all.length ? "Nothing matches." : "Nothing this month yet."}</p>
            ) : (
              [...days.entries()].map(([d, ts]) => (
                <div key={d} className="stack" style={{ gap: 0 }}>
                  <span className="sec" style={{ marginTop: 6 }}>
                    {dayName(d)}
                  </span>
                  {ts.map((t) => {
                    const bill = billOf(t);
                    return (
                      <div key={t.id} className="txn">
                        <span className="bname">
                          <strong>{tidy(t)}</strong>
                          <span className="small muted">
                            {catLabel(t.category ?? "")}
                            {t.pending ? " · pending" : ""}
                          </span>
                          {bill && <span className="tag auto" style={{ alignSelf: "flex-start", marginTop: 4 }}>Paid {bill}</span>}
                        </span>
                        <span className={`amt${t.amount < 0 ? " in" : ""}`}>
                          {t.amount < 0 ? "+" : "−"}
                          {money(Math.abs(t.amount))}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </section>
        </div>

        <div className="stack">
          <section className="card stack">
            <div className="row between">
              <span>Money out</span>
              <span className="num">{money(sum(out))}</span>
            </div>
            <div className="row between">
              <span>Money in</span>
              <span className="num in">{money(sum(inn))}</span>
            </div>
            {moved.length > 0 && (
              <div className="row between small muted">
                <span>Moved between accounts</span>
                <span className="num">{money(sum(moved))}</span>
              </div>
            )}
          </section>
          {cats.length > 0 && (
            <section className="card stack">
              <h2>Where it went</h2>
              {cats.map(([c, v]) => (
                <div key={c} className="stack" style={{ gap: 4 }}>
                  <div className="row between small">
                    <span>{catLabel(c)}</span>
                    <span className="num">{money(v, false)}</span>
                  </div>
                  <div className="meterbar" aria-hidden>
                    <i style={{ width: `${Math.max(2, Math.round((v / top) * 100))}%` }} />
                  </div>
                </div>
              ))}
            </section>
          )}
        </div>
      </div>
    </Shell>
  );
}
