import { redirect } from "next/navigation";
import { disconnectBank, restoreFromBank } from "../../bank-actions";
import { BankSync, ConnectBank } from "@/components/bank";
import { BankMark } from "@/components/bank-brand";
import { Submit } from "@/components/client";
import { FoundRow } from "@/components/found";
import { Back, Shell } from "@/components/shell";
import { loadBank } from "@/lib/bank";
import { loadBills, money } from "@/lib/bills";
import { loadMe } from "@/lib/home";
import { plaidConfigured } from "@/lib/plaid";

export const metadata = { title: "Bank · CoHab" };

const ago = (iso: string | null) => {
  if (!iso) return "not yet";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 2) return "just now";
  if (m < 60) return `${m} minutes ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} hour${h === 1 ? "" : "s"} ago` : `${Math.round(h / 24)} days ago`;
};

export default async function BankPage() {
  const { user, home } = await loadMe();
  if (!user || !home) redirect("/");
  const [{ links, waiting, dismissed }, { bills }] = await Promise.all([loadBank(user.id), loadBills(home.id)]);
  const tied = bills.filter((b) => !b.archived && b.match_key);
  const name = links[0]?.institution || "your bank";

  return (
    <Shell active="bills" wide>
      <Back href="/bills" label="Bills" />
      <h1>Bank connection</h1>
      <p className="muted">Only you see this page. Jenn sees the bills you add, never your transactions.</p>
      {!plaidConfigured ? (
        <p className="card">The Plaid keys aren&rsquo;t in Vercel yet.</p>
      ) : links.length === 0 ? (
        <section className="card stack">
          <BankMark name="Crew" height={26} />
          <p className="muted">You&rsquo;ll sign in through Plaid&rsquo;s own window; CoHab never sees your bank password. CoHab reads transactions only. It can&rsquo;t move money.</p>
          <ConnectBank />
        </section>
      ) : (
        <div className="split">
          <div className="stack">
            <section className="card stack">
              <h2>Waiting for a yes or no</h2>
              {waiting.length ? waiting.map((f) => <FoundRow key={f.id} f={f} bills={bills} back="/bills/bank" />) : <p className="muted">Nothing new. Charges that start repeating will show up here.</p>}
            </section>
            {dismissed.length > 0 && (
              <details className="card">
                <summary className="link">Marked &ldquo;not a bill&rdquo; ({dismissed.length})</summary>
                <div className="stack" style={{ marginTop: 8 }}>
                  {dismissed.map((f) => (
                    <div key={f.id} className="billrow">
                      <span className="bname">
                        <strong>{f.name}</strong>
                        <span className="small muted">{f.amount != null ? money(f.amount) : "Varies"}</span>
                      </span>
                      <span />
                      <form action={restoreFromBank.bind(null, f.id, "/bills/bank")}>
                        <Submit className="link small" pendingText="…">
                          Bring back
                        </Submit>
                      </form>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
          <div className="stack">
            {links.map((l) => (
              <section key={l.id} className="card stack">
                <h2>
                  <BankMark name={l.institution || "Bank"} height={24} />
                </h2>
                <p className="small muted">Last checked {ago(l.last_sync)}</p>
                {l.status === "relogin" && <p className="banner warm">The bank wants you to sign in again. Use &ldquo;Connect Crew&rdquo; below; it picks up where it left off.</p>}
                <BankSync auto={false} />
                <details>
                  <summary className="link small">Disconnect</summary>
                  <div className="stack" style={{ marginTop: 8 }}>
                    <p className="small">Bills you added stay, but stop marking themselves paid. On Plaid&rsquo;s free plan, connecting again later uses up one of your 10 connections.</p>
                    <form action={disconnectBank.bind(null, l.id)}>
                      <Submit className="btn small" pendingText="Disconnecting…">
                        Disconnect {l.institution || "the bank"}
                      </Submit>
                    </form>
                  </div>
                </details>
              </section>
            ))}
            <section className="card stack">
              <h2 className="row" style={{ gap: 8 }}>
                Tied to <BankMark name={name} height={18} />
              </h2>
              {tied.length ? (
                tied.map((b) => (
                  <div key={b.id} className="billrow">
                    <span className="bname">
                      <strong>{b.name}</strong>
                      <span className="small muted">Marks itself paid</span>
                    </span>
                    <span className="amt">{b.amount != null ? money(b.amount) : ""}</span>
                    <span />
                  </div>
                ))
              ) : (
                <p className="muted small">None yet. Bills you add from the list are tied automatically.</p>
              )}
            </section>
          </div>
        </div>
      )}
    </Shell>
  );
}
