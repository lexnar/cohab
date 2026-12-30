import Link from "next/link";
import { completeChore, toggleFlag } from "@/app/actions";
import { nameOf, roomLabel, type ChoreState, type Profile, type Room } from "@/lib/home";
import { lastDoneLabel } from "@/lib/time";
import { CheckIcon, FlagIcon, WeightIcon } from "./icons";
import { Submit } from "./client";

// One chore: what it is, a plain "last done" line, who it's weighing on, a big check
// button, and (for chores, not must-dos) the "bugging me" flag.
export function ChoreCard({
  c,
  members,
  meId,
  back,
  rooms,
  flagsLeft,
  showRoom,
}: {
  c: ChoreState;
  members: Profile[];
  meId: string;
  back: string;
  rooms?: Room[];
  flagsLeft?: number;
  showRoom?: boolean;
}) {
  const others = c.flaggedBy.filter((id) => id !== meId);
  const mine = c.flaggedBy.includes(meId);
  const room = showRoom && rooms ? rooms.find((r) => r.id === c.room_id) : null;
  const last = c.lastDone ? `Last done ${lastDoneLabel(c.lastDone)} · ${nameOf(members, c.lastBy, meId, c.lastByName)}` : "Not done yet";
  const doneToday = !c.due && c.lastDone && c.every_days === 1;
  return (
    <div className={`chore${others.length ? " weighing" : ""}`}>
      <div className="top">
        <span style={{ minWidth: 0 }}>
          <Link href={`/chore/${c.id}`} className="name">
            {c.name}
          </Link>
          <span className="sub">
            {room ? `${roomLabel(room)} · ` : ""}
            {last}
          </span>
        </span>
        <form action={completeChore.bind(null, c.id, back)} style={{ marginLeft: "auto" }} data-handoff={c.timer_minutes ? c.id : undefined}>
          <Submit className={`check${doneToday ? " done" : ""}`} aria-label={`Mark ${c.name} done`}>
            <CheckIcon />
          </Submit>
        </form>
      </div>
      {(others.length > 0 || c.kind === "chore") && (
        <div className="tags">
          {others.map((id) => (
            <span key={id} className="tag weigh">
              <WeightIcon />
              Weighing on {nameOf(members, id)}
            </span>
          ))}
          {c.kind === "chore" && (mine || (flagsLeft ?? 0) > 0) && (
            <form action={toggleFlag.bind(null, c.id)}>
              <Submit className="flag" aria-pressed={mine}>
                <FlagIcon on={mine} />
                {mine ? "Bugging me" : "Bugging me?"}
              </Submit>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

// Must-dos (pets, meds): short rows, always listed, never part of the game.
export function MustDoList({ items, members, meId, back }: { items: ChoreState[]; members: Profile[]; meId: string; back: string }) {
  if (!items.length) return null;
  return (
    <div className="stack">
      <span className="sec">Must-dos</span>
      {items.map((c) => (
        <div key={c.id} className="chore" style={{ padding: "10px 14px" }}>
          <div className="top">
            <span>
              <Link href={`/chore/${c.id}`} className="name">
                {c.name}
              </Link>
              <span className="sub">{c.lastDone ? `Last done ${lastDoneLabel(c.lastDone)} · ${nameOf(members, c.lastBy, meId, c.lastByName)}` : "Not done yet"}</span>
            </span>
            <form action={completeChore.bind(null, c.id, back)} style={{ marginLeft: "auto" }} data-handoff={c.timer_minutes ? c.id : undefined}>
              <Submit className="check" aria-label={`Mark ${c.name} done`}>
                <CheckIcon />
              </Submit>
            </form>
          </div>
        </div>
      ))}
    </div>
  );
}

export function MustDosCovered({ any }: { any: boolean }) {
  if (!any) return null;
  return (
    <div className="banner ok">
      <span style={{ color: "var(--ok)" }}>
        <CheckIcon size={20} />
      </span>
      <span>
        <strong style={{ fontWeight: 600 }}>Must-dos are covered.</strong> Everything else can wait.
      </span>
    </div>
  );
}

// Show a few; fold the rest away so the list never feels like a wall.
export function FewThenFold({ items, show, render, label }: { items: ChoreState[]; show: number; render: (c: ChoreState) => React.ReactNode; label: string }) {
  const first = items.slice(0, show);
  const rest = items.slice(show);
  return (
    <div className="stack">
      {first.map(render)}
      {rest.length > 0 && (
        <details>
          <summary className="fold">
            <span>
              {rest.length} more {label}
            </span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden>
              <path d="M6 9l6 6 6-6" />
            </svg>
          </summary>
          <div className="stack" style={{ marginTop: 10 }}>
            {rest.map(render)}
          </div>
        </details>
      )}
    </div>
  );
}
