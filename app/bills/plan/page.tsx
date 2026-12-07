import Link from "next/link";
import { redirect } from "next/navigation";
import { saveMoneyPrefs } from "../../actions";
import { Submit } from "@/components/client";
import { Back, Shell } from "@/components/shell";
import { cadenceLabel, loadBills, money, PAYDAYS, perMonth, shares, shortDate, type Bill } from "@/lib/bills";
import { loadMe } from "@/lib/home";

export const metadata = { title: "Crew plan · CoHab" };

// What each pocket needs, and what each person moves into it per paycheck. This is the
// sheet to set Crew's automations from.
export default async function PlanPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { saved } = await searchParams;
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const { bills, prefs } = await loadBills(home.id);
  const live = bills.filter((b) => !b.archived && b.cadence !== "once");
  const cushion = 1 + (prefs.cushion ?? 0) / 100;
  const need = (b: Bill) => perMonth(b) * (b.varies ? cushion : 1);
  const pockets = [...new Set(live.map((b) => b.pocket || "No pocket yet"))].sort((a, b) => (a === "No pocket yet" ? 1 : b === "No pocket yet" ? -1 : a.localeCompare(b)));
  const payday = (id: string) => PAYDAYS.find((p) => p.v === (prefs.paydays?.[id] ?? "biweekly")) ?? PAYDAYS[0];
  const name = (id: string) => (id === user.id ? "You" : members.find((m) => m.id === id)?.display_name || "Them");

  const rows = pockets.map((pocket) => {
    const list = live.filter((b) => (b.pocket || "No pocket yet") === pocket);
    const monthly = list.reduce((a, b) => a + need(b), 0);
    const per: Record<string, number> = {};
    for (const b of list) for (const [id, f] of Object.entries(shares(b, members))) per[id] = (per[id] ?? 0) + need(b) * f;
    return { pocket, list, monthly, per };
  });
  const totalPer: Record<string, number> = {};
  for (const r of rows) for (const [id, v] of Object.entries(r.per)) totalPer[id] = (totalPer[id] ?? 0) + v;
  const perCheck = (id: string, monthly: number) => (monthly * 12) / payday(id).perYear;

  return (
    <Shell active="bills" wide>
      <Back href="/bills" label="Bills" />
      <h1>Crew plan</h1>
      <p className="muted">What each pocket needs, and how much each of you moves in per paycheck. Set Crew&rsquo;s automations to match, and they&rsquo;ll cover every bill here.</p>
      {saved && <p className="banner ok">Saved.</p>}

      {live.length === 0 ? (
        <p className="card">
          Add some bills first, with the pocket each one is paid from. <Link href="/bills/new" className="link">Add a bill</Link>
        </p>
      ) : (
        <div className="split">
          <div className="stack">
            <section className="card stack">
              <h2>Each payday</h2>
              <table className="ptable">
                <thead>
                  <tr>
                    <th>Pocket</th>
                    {members.map((m) => (
                      <th key={m.id} className="num">
                        {name(m.id)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.pocket}>
                      <td>
                        <strong>{r.pocket}</strong>
                        <span className="small muted" style={{ display: "block" }}>
                          {money(r.monthly)} a month
                        </span>
                      </td>
                      {members.map((m) => (
                        <td key={m.id} className="num">
                          {r.per[m.id] ? money(perCheck(m.id, r.per[m.id])) : <span className="muted">—</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr>
                    <td>
                      <strong>All bills</strong>
                    </td>
                    {members.map((m) => (
                      <td key={m.id} className="num">
                        <strong>{money(perCheck(m.id, totalPer[m.id] ?? 0))}</strong>
                        <span className="small muted" style={{ display: "block" }}>
                          {payday(m.id).label.toLowerCase()}
                        </span>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
              <p className="small muted">Bills that vary get a {prefs.cushion}% cushion. Yearly and quarterly bills are spread out, so the money is there when they land.</p>
            </section>

            <section className="card stack">
              <h2>Setting it up in Crew</h2>
              <ol className="stack" style={{ paddingLeft: 20, margin: 0 }}>
                {rows
                  .filter((r) => r.pocket !== "No pocket yet")
                  .map((r) => (
                    <li key={r.pocket}>
                      Make a pocket called <strong>{r.pocket.replace(/^Crew\s*·\s*/i, "")}</strong> if it isn&rsquo;t there yet.
                      {members.map((m) => (r.per[m.id] ? ` ${name(m.id)}: move ${money(perCheck(m.id, r.per[m.id]))} in each payday.` : "")).join("")}
                    </li>
                  ))}
                <li>For bills marked autopay, point their autopay at the pocket listed for them below.</li>
                {rows.some((r) => r.pocket === "No pocket yet") && <li>A few bills don&rsquo;t have a pocket yet. Pick one for each and this list fills in.</li>}
              </ol>
            </section>
          </div>

          <div className="stack">
            {rows.map((r) => (
              <section key={r.pocket} className="card stack">
                <div className="row between">
                  <h2>{r.pocket}</h2>
                  <span className="num">{money(r.monthly, false)}/mo</span>
                </div>
                {r.list.map((b) => (
                  <Link key={b.id} href={`/bill/${b.id}`} className="billrow" style={{ color: "inherit", textDecoration: "none" }}>
                    <span className="bname">
                      <strong>{b.name}</strong>
                      <span className="small muted">
                        {cadenceLabel(b.cadence)}
                        {b.next_due ? ` · next ${shortDate(b.next_due)}` : ""}
                        {b.autopay ? " · autopay" : ""}
                      </span>
                    </span>
                    <span className="amt">{money(need(b))}</span>
                    <span className="small muted">/mo</span>
                  </Link>
                ))}
              </section>
            ))}

            <form action={saveMoneyPrefs} className="card form">
              <h2>Paydays</h2>
              {members.map((m) => (
                <label key={m.id} className="stack" style={{ gap: 4 }}>
                  <span className="label">{name(m.id)} get{m.id === user.id ? "" : "s"} paid</span>
                  <select name={`payday_${m.id}`} className="field" defaultValue={payday(m.id).v}>
                    {PAYDAYS.map((p) => (
                      <option key={p.v} value={p.v}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              <label className="stack" style={{ gap: 4 }}>
                <span className="label">Cushion for bills that vary</span>
                <select name="cushion" className="field" defaultValue={prefs.cushion}>
                  {[0, 5, 10, 15, 20, 25].map((c) => (
                    <option key={c} value={c}>
                      {c}%
                    </option>
                  ))}
                </select>
              </label>
              <Submit pendingText="Saving…">Save</Submit>
            </form>
          </div>
        </div>
      )}
    </Shell>
  );
}
