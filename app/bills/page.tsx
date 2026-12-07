import Link from "next/link";
import { redirect } from "next/navigation";
import { undoPayment } from "../actions";
import { BankSync, ConnectBank } from "@/components/bank";
import { BankMark } from "@/components/bank-brand";
import { BillRow, DeadlineBanner } from "@/components/bills";
import { FoundCard } from "@/components/found";
import { loadBank } from "@/lib/bank";
import { plaidConfigured } from "@/lib/plaid";
import { Submit } from "@/components/client";
import { Shell } from "@/components/shell";
import { daysUntil, loadBills, money, monthBounds, occurrences, perMonth, shares, shortDate } from "@/lib/bills";
import { loadMe, nameOf } from "@/lib/home";
import { todayKey } from "@/lib/time";

export const metadata = { title: "Bills · CoHab" };

export default async function BillsPage() {
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const [{ bills, payments }, bank] = await Promise.all([loadBills(home.id), plaidConfigured ? loadBank(home.id) : null]);
  const bankName = bank?.links[0]?.institution || "Crew";
  const today = todayKey();
  const { first, last, name: month } = monthBounds(today);
  const live = bills.filter((b) => !b.archived);
  const byId = new Map(bills.map((b) => [b.id, b]));

  // This month: what's been paid against this month's due dates, and what's still to come.
  const paidThisMonth = payments.filter((p) => p.due >= first && p.due <= last);
  const comingThisMonth = live.flatMap((b) => occurrences(b, first, last).map((due) => ({ b, due })));
  const paidTotal = paidThisMonth.reduce((a, p) => a + (p.amount ?? 0), 0);
  const leftTotal = comingThisMonth.reduce((a, x) => a + (x.b.amount ?? 0), 0);
  const total = paidTotal + leftTotal;
  const mine: Record<string, number> = {};
  for (const x of [...paidThisMonth.map((p) => ({ b: byId.get(p.bill_id), amt: p.amount ?? 0 })), ...comingThisMonth.map((x) => ({ b: x.b, amt: x.b.amount ?? 0 }))]) {
    if (!x.b) continue;
    for (const [id, f] of Object.entries(shares(x.b, members))) mine[id] = (mine[id] ?? 0) + x.amt * f;
  }

  const soon = live.filter((b) => b.next_due && daysUntil(b.next_due, today) <= 14).sort((a, b) => (a.next_due! < b.next_due! ? -1 : 1));
  const later = live.filter((b) => b.next_due && daysUntil(b.next_due, today) > 14).sort((a, b) => (a.next_due! < b.next_due! ? -1 : 1));
  const recent = payments.filter((p) => daysUntil(p.paid_on, today) >= -21).slice(0, 12);
  const monthly = live.reduce((a, b) => a + perMonth(b), 0);

  return (
    <Shell active="bills" wide>
      <div className="row between wrap">
        <h1>Bills</h1>
        <span className="row">
          <Link href="/bills/plan" className="btn small">
            Crew plan
          </Link>
          <Link href="/bills/new" className="btn small primary">
            Add a bill
          </Link>
        </span>
      </div>

      {live.filter((b) => b.deadline).map((b) => (
        <DeadlineBanner key={b.id} b={b} link />
      ))}
      {bank && bank.links.length === 0 && (
        <section className="card stack">
          <BankMark name="Crew" height={26} />
          <p className="muted">CoHab finds the charges that repeat and offers them as bills, marks them paid when they come through, and keeps your transactions in one place. It can&rsquo;t move money.</p>
          <ConnectBank />
        </section>
      )}
      {bank && bank.links.length > 0 && (
        <>
          <FoundCard found={bank.waiting} bills={bills} institution={bankName} />
          <div className="row between wrap small muted">
            <span>
              Connected to <BankMark name={bankName} height={14} />. <BankSync auto={false} />
            </span>
            <span className="row" style={{ gap: 14 }}>
              <Link href="/bills/transactions" className="link small">
                Transactions
              </Link>
              <Link href="/bills/bank" className="link small">
                Bank connection
              </Link>
            </span>
          </div>
        </>
      )}

      {live.length === 0 ? (
        <section className="card stack">
          <h2>Nothing here yet</h2>
          <p className="muted">Add the bills you share (rent, utilities, phones, subscriptions). Each one takes a name, an amount and a date; the rest is optional.</p>
          <Link href="/bills/new" className="btn primary" style={{ alignSelf: "flex-start" }}>
            Add the first bill
          </Link>
        </section>
      ) : (
        <div className="split">
          <div className="stack">
            <section className="card stack">
              <span className="sec">{month}</span>
              <div className="row between wrap">
                <span>
                  <span className="num" style={{ fontSize: "1.6em" }}>{money(total, false)}</span> <span className="muted">in bills</span>
                </span>
                <span className="small muted">
                  {money(paidTotal, false)} paid · {money(leftTotal, false)} to go
                </span>
              </div>
              <div className="meterbar" aria-hidden>
                <i style={{ width: `${total ? Math.round((paidTotal / total) * 100) : 0}%` }} />
              </div>
              {members.length > 1 && (
                <p className="small muted">
                  {members.map((m) => `${m.id === user.id ? "Your" : `${m.display_name || "Their"}'s`} share ${money(mine[m.id] ?? 0, false)}`).join(" · ")}
                </p>
              )}
            </section>

            <section className="card stack">
              <h2>Next two weeks</h2>
              {soon.length ? soon.map((b) => <BillRow key={b.id} b={b} back="/bills" members={members} meId={user.id} payments={payments} />) : <p className="muted">Nothing due. Nice and quiet.</p>}
            </section>

            {later.length > 0 && (
              <section className="card stack">
                <h2>After that</h2>
                {later.map((b) => (
                  <BillRow key={b.id} b={b} back="/bills" members={members} meId={user.id} payments={payments} />
                ))}
              </section>
            )}
          </div>

          <div className="stack">
            <section className="card stack">
              <h2>Paid lately</h2>
              {recent.length ? (
                recent.map((p) => (
                  <div key={p.id} className="billrow">
                    <Link href={`/bill/${p.bill_id}`} className="bname">
                      <strong>{byId.get(p.bill_id)?.name ?? "Bill"}</strong>
                      <span className="small muted">
                        {p.auto ? "Autopay" : `Paid by ${nameOf(members, p.paid_by, user.id)}`} · {shortDate(p.paid_on)}
                      </span>
                    </Link>
                    <span className="amt">{money(p.amount)}</span>
                    {!p.auto && daysUntil(p.paid_on, today) >= -2 ? (
                      <form action={undoPayment.bind(null, p.id, "/bills")}>
                        <Submit className="link small" pendingText="…">
                          Undo
                        </Submit>
                      </form>
                    ) : (
                      <span />
                    )}
                  </div>
                ))
              ) : (
                <p className="muted">Payments show up here as you mark them.</p>
              )}
            </section>
            <section className="card stack">
              <div className="row between">
                <h2>Every month, on average</h2>
                <span className="num">{money(monthly, false)}</span>
              </div>
              <p className="small muted">Yearly and quarterly bills spread out by month, so you can see what to set aside.</p>
              <Link href="/bills/plan" className="link">
                See it by Crew pocket and payday
              </Link>
            </section>
          </div>
        </div>
      )}
    </Shell>
  );
}
