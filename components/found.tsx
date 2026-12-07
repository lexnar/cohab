import Link from "next/link";
import { addFromBank, dismissFromBank, tieToBill } from "@/app/bank-actions";
import { lookalike, type Found } from "@/lib/bank";
import { cadenceLabel, dueLabel, money, type Bill } from "@/lib/bills";
import { BankMark } from "./bank-brand";
import { Submit } from "./client";

// One recurring charge from the bank, waiting for a yes or no.
export function FoundRow({ f, bills, back }: { f: Found; bills: Bill[]; back: string }) {
  const like = lookalike(f, bills);
  return (
    <div className="found">
      <div className="bname">
        <strong>{f.name}</strong>
        <span className="small muted">
          {f.amount != null ? `${f.varies ? "~" : ""}${money(f.amount)}` : "Varies"} · {cadenceLabel(f.cadence).toLowerCase()}
          {f.next_due ? ` · next ${dueLabel(f.next_due).replace(/^Due /, "").toLowerCase()}` : ""}
          {f.seen > 1 ? ` · seen ${f.seen} times` : ""}
        </span>
      </div>
      <div className="row wrap" style={{ gap: 8 }}>
        {like ? (
          <form action={tieToBill.bind(null, f.id, like.id, back)}>
            <Submit className="btn small primary" pendingText="…">
              That&rsquo;s {like.name}
            </Submit>
          </form>
        ) : (
          <form action={addFromBank.bind(null, f.id, back)}>
            <Submit className="btn small primary" pendingText="Adding…">
              Add as a bill
            </Submit>
          </form>
        )}
        {like && (
          <form action={addFromBank.bind(null, f.id, back)}>
            <Submit className="btn small" pendingText="Adding…">
              Add separately
            </Submit>
          </form>
        )}
        <form action={dismissFromBank.bind(null, f.id, back)}>
          <Submit className="btn small" pendingText="…">
            Not a bill
          </Submit>
        </form>
      </div>
    </div>
  );
}

// The few charges waiting on the Bills tab; the rest are one tap away.
export function FoundCard({ found, bills, institution, show = 4 }: { found: Found[]; bills: Bill[]; institution: string; show?: number }) {
  if (!found.length) return null;
  return (
    <section className="card stack">
      <div className="row between wrap">
        <h2 className="row" style={{ gap: 8 }}>
          Found in <BankMark name={institution} height={18} />
        </h2>
        <span className="small muted">Only you see this</span>
      </div>
      <p className="small muted">Charges that repeat. Add the ones that are bills; they&rsquo;ll mark themselves paid when the charge comes through.</p>
      {found.slice(0, show).map((f) => (
        <FoundRow key={f.id} f={f} bills={bills} back="/bills" />
      ))}
      {found.length > show && (
        <Link href="/bills/bank" className="link">
          {found.length - show} more
        </Link>
      )}
    </section>
  );
}
