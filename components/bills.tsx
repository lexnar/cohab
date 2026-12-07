import Link from "next/link";
import { payBill } from "@/app/actions";
import { CADENCES, dueLabel, monthGrid, money, owedDates, shortDate, type Bill, type Payment } from "@/lib/bills";
import type { Profile } from "@/lib/home";
import { Submit } from "./client";

// One bill in a list: name, when, how much, where from, and a Paid button.
export function BillRow({ b, back, members, meId, payments }: { b: Bill; back: string; members: Profile[]; meId: string; payments?: Payment[] }) {
  const who = b.payer ? (b.payer === meId ? "You" : members.find((m) => m.id === b.payer)?.display_name || "Someone") : null;
  const owed = owedDates(b).length;
  return (
    <div className="billrow">
      <Link href={`/bill/${b.id}`} className="bname">
        <strong>{b.name}</strong>
        <span className="small muted">
          {owed > 1 ? `${owed} still owed, oldest ${shortDate(b.next_due!)}` : b.next_due ? dueLabel(b.next_due) : "Done"}
          {b.pocket ? ` · ${b.pocket}` : ""}
          {who ? ` · ${who}` : ""}
        </span>
      </Link>
      <span className="amt">
        {b.amount == null ? "Varies" : `${b.varies ? "~" : ""}${money(b.amount)}`}
      </span>
      {b.autopay ? (
        <span className="tag auto" title="Paid automatically">
          Autopay
        </span>
      ) : b.next_due ? (
        <form action={payBill.bind(null, b.id, back)}>
          <Submit className="btn small" pendingText="…">
            Paid
          </Submit>
        </form>
      ) : null}
      {owed > 0 && payments && (
        <Link href={`/bill/${b.id}`} className="inline-months" aria-label={`${b.name}, month by month`}>
          <MonthTracker cells={monthGrid(b, payments).filter((c) => c.state !== "untracked")} compact />
        </Link>
      )}
    </div>
  );
}

// Adding or changing a bill. Everything but the name and date is optional.
export function BillForm({ action, bill, members, meId, pockets, categories, submit, another }: { action: (fd: FormData) => Promise<void>; bill?: Bill; members: Profile[]; meId: string; pockets: string[]; categories: string[]; submit: string; another?: boolean }) {
  const custom = bill && Object.keys(bill.split ?? {}).length > 0;
  return (
    <form action={action} className="card form">
      <label className="label" htmlFor="b-name">
        What is it?
      </label>
      <input id="b-name" name="name" className="field" required maxLength={60} defaultValue={bill?.name} placeholder="Electric, rent, phone…" />

      <div className="grid2">
        <label className="stack" style={{ gap: 4 }}>
          <span className="label">Amount</span>
          <input name="amount" className="field" inputMode="decimal" defaultValue={bill?.amount ?? ""} placeholder="$0.00" />
        </label>
        <label className="stack" style={{ gap: 4 }}>
          <span className="label">Next due</span>
          <input name="next_due" type="date" className="field" required defaultValue={bill?.next_due ?? ""} />
        </label>
      </div>
      <label className="toggle">
        <span>
          Amount changes month to month
          <span className="muted small" style={{ display: "block" }}>
            Put a typical amount above; you can enter the real one when you pay
          </span>
        </span>
        <input type="checkbox" name="varies" defaultChecked={bill?.varies} />
      </label>

      <label className="stack" style={{ gap: 4 }}>
        <span className="label">How often</span>
        <select name="cadence" className="field" defaultValue={bill?.cadence ?? "monthly"}>
          {CADENCES.map((c) => (
            <option key={c.v} value={c.v}>
              {c.label}
            </option>
          ))}
        </select>
      </label>

      <label className="toggle">
        <span>
          On autopay
          <span className="muted small" style={{ display: "block" }}>
            Marks itself paid when the day comes. No reminders.
          </span>
        </span>
        <input type="checkbox" name="autopay" defaultChecked={bill?.autopay} />
      </label>

      <div className="grid2">
        <label className="stack" style={{ gap: 4 }}>
          <span className="label">Paid from</span>
          <input name="pocket" className="field" list="pockets" maxLength={60} defaultValue={bill?.pocket} placeholder="Crew · Bills" />
        </label>
        <label className="stack" style={{ gap: 4 }}>
          <span className="label">Category</span>
          <input name="category" className="field" list="categories" maxLength={40} defaultValue={bill?.category} placeholder="Utilities" />
        </label>
      </div>
      <datalist id="pockets">
        {pockets.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <datalist id="categories">
        {categories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      <fieldset className="stack splitbox" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="label" style={{ marginBottom: 8 }}>
          Whose bill
        </legend>
        <div className="chips">
          <label>
            <input type="radio" name="payer" value="" defaultChecked={!bill?.payer} className="sr" />
            <span className="chip">Shared</span>
          </label>
          {members.map((m) => (
            <label key={m.id}>
              <input type="radio" name="payer" value={m.id} defaultChecked={bill?.payer === m.id} className="sr" />
              <span className="chip">{m.id === meId ? "Mine" : m.display_name || "Theirs"}</span>
            </label>
          ))}
        </div>
        <div className="shared-only stack" style={{ gap: 8 }}>
          <div className="chips">
            <label>
              <input type="radio" name="split_mode" value="even" defaultChecked={!custom} className="sr" />
              <span className="chip">Split evenly</span>
            </label>
            <label>
              <input type="radio" name="split_mode" value="custom" defaultChecked={custom} className="sr" />
              <span className="chip">Split differently</span>
            </label>
          </div>
          <div className="custom-split grid2">
            {members.map((m) => (
              <label key={m.id} className="stack" style={{ gap: 4 }}>
                <span className="label">{m.id === meId ? "You" : m.display_name || "Them"} (%)</span>
                <input name={`split_${m.id}`} className="field" inputMode="numeric" defaultValue={bill?.split?.[m.id] ?? Math.round(100 / Math.max(1, members.length))} />
              </label>
            ))}
          </div>
        </div>
      </fieldset>

      <details>
        <summary className="link">More: reminder, deadline, where to pay, notes</summary>
        <div className="stack" style={{ marginTop: 10 }}>
          <label className="stack" style={{ gap: 4 }}>
            <span className="label">Heads-up</span>
            <select name="remind_days" className="field" defaultValue={bill?.remind_days ?? 2}>
              <option value={0}>On the day</option>
              <option value={1}>1 day before</option>
              <option value={2}>2 days before</option>
              <option value={3}>3 days before</option>
              <option value={5}>5 days before</option>
              <option value={7}>A week before</option>
            </select>
          </label>
          <div className="grid2">
            <label className="stack" style={{ gap: 4 }}>
              <span className="label">A deadline</span>
              <input name="deadline" type="date" className="field" defaultValue={bill?.deadline ?? ""} />
            </label>
            <label className="stack" style={{ gap: 4 }}>
              <span className="label">What needs doing by then</span>
              <input name="deadline_note" className="field" maxLength={120} defaultValue={bill?.deadline_note ?? ""} placeholder="Extend the deferment" />
            </label>
          </div>
          <label className="toggle">
            <span>
              Only while this bill is behind
              <span className="muted small" style={{ display: "block" }}>
                The deadline goes quiet once you&rsquo;re caught up
              </span>
            </span>
            <input type="checkbox" name="deadline_if_behind" defaultChecked={bill?.deadline_if_behind ?? true} />
          </label>
          <label className="stack" style={{ gap: 4 }}>
            <span className="label">Where to pay (link)</span>
            <input name="link" className="field" inputMode="url" maxLength={300} defaultValue={bill?.link} placeholder="pseg.com" />
          </label>
          <label className="stack" style={{ gap: 4 }}>
            <span className="label">Notes</span>
            <textarea name="notes" className="field" rows={3} maxLength={1000} defaultValue={bill?.notes} placeholder="Account number hint, who to call, anything" />
          </label>
        </div>
      </details>

      <div className="row wrap">
        <Submit pendingText="Saving…">{submit}</Submit>
        {another && (
          <Submit className="btn" name="another" value="1" pendingText="Saving…">
            Save and add another
          </Submit>
        )}
      </div>
    </form>
  );
}

// "Extend the deferment by Wed, Dec 31": shown while it matters.
export function DeadlineBanner({ b, link = false }: { b: Bill; link?: boolean }) {
  if (!b.deadline || b.archived) return null;
  const behind = owedDates(b).length > 0;
  if (b.deadline_if_behind !== false && !behind) return null;
  const days = Math.round((new Date(`${b.deadline}T12:00:00Z`).getTime() - new Date(`${new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" })}T12:00:00Z`).getTime()) / 86400000);
  if (days < 0) return null;
  const when = days === 0 ? "today" : days === 1 ? "tomorrow" : `by ${dueLabel(b.deadline).replace(/^Due /, "")} (${days} days)`;
  const body = (
    <>
      <span aria-hidden style={{ fontWeight: 700 }}>
        ◷
      </span>
      <span>
        <strong style={{ fontWeight: 600 }}>
          {b.name}: {b.deadline_note || "deadline"}
        </strong>{" "}
        {when}
        {b.deadline_if_behind !== false ? ", if it isn\u2019t caught up by then" : ""}
      </span>
    </>
  );
  return link ? (
    <a href={`/bill/${b.id}`} className="banner warm" style={{ textDecoration: "none" }}>
      {body}
    </a>
  ) : (
    <p className="banner warm">{body}</p>
  );
}

const MARK: Record<string, string> = { paid: "✓", scheduled: "◷", owed: "✗", upcoming: "·", untracked: "–" };
const WORD: Record<string, string> = { paid: "Paid", scheduled: "Scheduled", owed: "Owed", upcoming: "Coming up", untracked: "Not tracked" };

// Month by month: ✓ paid, ◷ scheduled, ✗ still owed. Words too, never color alone.
export function MonthTracker({ cells, compact = false }: { cells: { key: string; label: string; due: string; state: string; payment?: { paid_on: string } }[]; compact?: boolean }) {
  if (!cells.length) return null;
  return (
    <div className={`months${compact ? " compact" : ""}`} role="list">
      {cells.map((c) => (
        <div key={c.key} className={`month ${c.state}`} role="listitem" aria-label={`${c.label}: ${WORD[c.state]}`}>
          <span className="m">{c.label}</span>
          <span className="mark" aria-hidden>
            {MARK[c.state]}
          </span>
          {!compact && <span className="w">{c.state === "scheduled" && c.payment ? shortDate(c.payment.paid_on) : WORD[c.state]}</span>}
        </div>
      ))}
    </div>
  );
}
