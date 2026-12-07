import { notFound, redirect } from "next/navigation";
import { archiveBill, payBill, undoPayment, updateBill } from "../../actions";
import { BillForm, DeadlineBanner, MonthTracker } from "@/components/bills";
import { Submit } from "@/components/client";
import { Back, Shell } from "@/components/shell";
import { cadenceLabel, dueLabel, isScheduled, loadBills, monthGrid, money, owedDates, perMonth, shares, shortDate } from "@/lib/bills";
import { todayKey } from "@/lib/time";
import { loadMe, nameOf } from "@/lib/home";

export const metadata = { title: "Bill · CoHab" };

export default async function BillPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const { bills, payments } = await loadBills(home.id);
  const b = bills.find((x) => x.id === id);
  if (!b) notFound();
  const history = payments.filter((p) => p.bill_id === b.id);
  const pockets = [...new Set(["Crew · Bills", ...bills.map((x) => x.pocket).filter(Boolean)])];
  const categories = [...new Set(bills.map((x) => x.category).filter(Boolean))];
  const split = Object.entries(shares(b, members));
  const back = `/bill/${b.id}`;
  const today = todayKey();
  const owed = owedDates(b, today);
  const cells = monthGrid(b, payments, today);

  return (
    <Shell active="bills" wide>
      <Back href="/bills" label="Bills" />
      <div className="split">
        <div className="stack">
          <section className="card stack">
            <div className="row between wrap">
              <h1 style={{ margin: 0 }}>{b.name}</h1>
              <span className="num" style={{ fontSize: "1.4em" }}>
                {b.amount == null ? "Varies" : `${b.varies ? "~" : ""}${money(b.amount)}`}
              </span>
            </div>
            {saved && <p className="banner ok">Saved.</p>}
            <p className="muted">
              {b.archived ? "Not active" : b.next_due ? dueLabel(b.next_due) : "Done"} · {cadenceLabel(b.cadence)}
              {b.autopay ? " · Autopay" : ""}
              {b.pocket ? ` · from ${b.pocket}` : ""}
            </p>
            <p className="small muted">
              {split.map(([uid, f]) => `${nameOf(members, uid, user.id).replace(/^you$/, "You")} ${Math.round(f * 100)}%`).join(" · ")}
              {b.cadence !== "monthly" && b.cadence !== "once" ? ` · about ${money(perMonth(b))} a month` : ""}
            </p>
            {b.link && (
              <a href={b.link} target="_blank" rel="noopener noreferrer" className="link">
                Where to pay ↗
              </a>
            )}
            {b.notes && <p style={{ whiteSpace: "pre-wrap" }}>{b.notes}</p>}
            <DeadlineBanner b={b} />
          </section>

          {(cells.length > 0 || owed.length > 0) && (
            <section className="card stack">
              <div className="row between wrap">
                <h2>Month by month</h2>
                {owed.length > 0 && (
                  <span className="small">
                    {owed.length} still owed{b.amount != null ? ` · ${money(owed.length * b.amount)}` : ""}
                  </span>
                )}
              </div>
              <MonthTracker cells={cells} />
              {owed.length === 0 && cells.length > 0 && <p className="small muted">All caught up.</p>}
            </section>
          )}

          {!b.archived && b.next_due && (
            <section className="card stack">
              <h2>{owed.length > 1 ? `Next to pay: ${new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long" }).format(new Date(`${b.next_due}T12:00:00Z`))}` : `Paying ${shortDate(b.next_due)}`}</h2>
              <form action={payBill.bind(null, b.id, back)} className="form">
                <div className="grid2">
                  <label className="stack" style={{ gap: 4 }}>
                    <span className="label">Date it goes out</span>
                    <input name="when" type="date" className="field" defaultValue={today} />
                  </label>
                  <label className="stack" style={{ gap: 4 }}>
                    <span className="label">Amount</span>
                    <input name="amount" className="field" inputMode="decimal" placeholder={b.amount != null ? String(b.amount) : "$0.00"} />
                  </label>
                </div>
                <div className="row wrap">
                  <Submit name="kind" value="paid" pendingText="Saving…">
                    Paid
                  </Submit>
                  <Submit className="btn" name="kind" value="scheduled" pendingText="Saving…">
                    Scheduled
                  </Submit>
                </div>
                <p className="small muted">Scheduled payments show as ◷ until their day, then count as paid. If the bank is connected, the real charge confirms it.</p>
              </form>
            </section>
          )}

          <section className="card stack">
            <h2>History</h2>
            {history.length ? (
              history.map((p, i) => (
                <div key={p.id} className="billrow">
                  <span className="bname">
                    <strong>{shortDate(p.due)}</strong>
                    <span className="small muted">
                      {isScheduled(p, today) ? `Scheduled for ${shortDate(p.paid_on)}` : p.auto ? "Autopay" : `${nameOf(members, p.paid_by, user.id).replace(/^you$/, "You")} paid ${shortDate(p.paid_on)}`}
                      {p.note ? ` · ${p.note}` : ""}
                    </span>
                  </span>
                  <span className="amt">{money(p.amount)}</span>
                  {i === 0 && !p.auto ? (
                    <form action={undoPayment.bind(null, p.id, back)}>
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
              <p className="muted">Nothing paid yet.</p>
            )}
          </section>
        </div>

        <div className="stack">
          <h2>Change it</h2>
          <BillForm action={updateBill.bind(null, b.id)} bill={b} members={members} meId={user.id} pockets={pockets} categories={categories} submit="Save" />
          <form action={archiveBill.bind(null, b.id, !b.archived)}>
            <Submit className="link" pendingText="…">
              {b.archived ? "Bring this bill back" : "Stop tracking this bill"}
            </Submit>
          </form>
        </div>
      </div>
    </Shell>
  );
}
