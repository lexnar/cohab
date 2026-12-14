import Link from "next/link";
import { completeChore, completeMany } from "@/app/actions";
import { choreLabel, nameOf, type ChoreState, type Measure, type MustDoGroup, type Pet, type Profile } from "@/lib/home";
import { lastDoneLabel } from "@/lib/time";
import { Submit } from "./client";
import { CheckIcon } from "./icons";

export function PetPhoto({ pet, size = 56 }: { pet: Pick<Pet, "photo" | "name">; size?: number }) {
  if (!pet.photo) {
    return (
      <span className="av" style={{ width: size, height: size, background: "var(--accent)", fontSize: size / 2.4 }} aria-hidden>
        {pet.name.slice(0, 1)}
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={pet.photo} alt="" width={size} height={size} style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover", flex: "none" }} />;
}

// "12 weeks" for puppies and kittens, "6 months", "5 years".
export function ageText(born: string | null) {
  if (!born) return "";
  const days = (Date.now() - new Date(`${born}T12:00:00Z`).getTime()) / 86400000;
  if (days < 0) return "";
  const weeks = Math.floor(days / 7);
  const months = Math.floor(days / 30.44);
  if (days < 365) return `${weeks} weeks (${months} months)`;
  const years = Math.floor(days / 365.25);
  return `${years} ${years === 1 ? "year" : "years"}`;
}

// Pill and food colors, as words, so the screen matches what's in your hand.
const COLORS: Record<string, string> = { peach: "#f2a88e", red: "#c73a3a", yellow: "#f2cf4a", green: "#5bb06a", pink: "#f0a7c4", white: "#f4f4f0", blue: "#6f9fd8" };
export function PillDot({ color }: { color?: string }) {
  if (!color || !COLORS[color]) return null;
  return <span aria-hidden style={{ flex: "none", width: 16, height: 16, borderRadius: "50%", background: COLORS[color], border: "2px solid var(--ink)", display: "inline-block" }} />;
}

// A pet task as a checklist row: what, how much, where it's kept, and a big check.
export function TaskRow({ c, members, meId, back, showPet }: { c: ChoreState; members: Profile[]; meId: string; back: string; showPet?: string }) {
  const d = c.details ?? {};
  const doneNow = !c.due && c.lastDone != null;
  const sub = [d.amount, d.where].filter(Boolean).join(" · ");
  return (
    <div className={`chore${doneNow ? " done-row" : ""}`}>
      <div className="top">
        <PillDot color={d.color} />
        <span style={{ minWidth: 0 }}>
          <span className="name">
            {showPet ? `${showPet}: ` : ""}
            {choreLabel(c)}
          </span>
          {sub && <span className="sub">{sub}</span>}
          <span className="sub">{c.lastDone ? `Last done ${lastDoneLabel(c.lastDone)} · ${nameOf(members, c.lastBy, meId, c.lastByName)}` : "Not done yet"}</span>
        </span>
        <form action={completeChore.bind(null, c.id, back)} style={{ marginLeft: "auto" }}>
          <Submit className={`check${doneNow ? " done" : ""}`} aria-label={`Mark ${c.name} done`}>
            <CheckIcon />
          </Submit>
        </form>
      </div>
      {d.note && (
        <details>
          <summary className="link small">How to</summary>
          <p className="small" style={{ marginTop: 4 }}>
            {d.note}
          </p>
        </details>
      )}
    </div>
  );
}

function groupSummary(g: MustDoGroup) {
  if (g.key === "tanks") return g.items.map((c) => c.details?.area).filter(Boolean).join(", ");
  if (g.items.length === 1) return choreLabel(g.items[0]);
  const names = g.items.map((c) => c.name.split(" ")[0]);
  return `${g.items.length} things · ${[...new Set(names)].slice(0, 3).join(", ")}${new Set(names).size > 3 ? "…" : ""}`;
}

// Home screen: must-dos grouped (the cats, each dog, the tanks) with "all done" per group.
export function MustDoGroups({ groups, back }: { groups: MustDoGroup[]; back: string }) {
  if (!groups.length) return null;
  return (
    <div className="stack">
      <span className="sec">Must-dos</span>
      {groups.map((g) => (
        <div key={g.key} className="chore" style={{ padding: "10px 14px" }}>
          <div className="top">
            {g.photo !== undefined && <PetPhoto pet={{ photo: g.photo ?? null, name: g.label }} size={40} />}
            <Link href={g.href} style={{ minWidth: 0, textDecoration: "none", color: "inherit" }}>
              <span className="name">{g.label}</span>
              <span className="sub">{groupSummary(g)}</span>
            </Link>
            <form action={completeMany.bind(null, g.items.map((c) => c.id), back)} style={{ marginLeft: "auto" }}>
              <Submit className="check" aria-label={`Mark everything for ${g.label} done`}>
                <CheckIcon />
              </Submit>
            </form>
          </div>
        </div>
      ))}
      <p className="muted small">Tap a name to do them one at a time, or the check if it&rsquo;s all done.</p>
    </div>
  );
}

// Growth chart: weight (or height) over time, the pet in bold, littermates lighter.
export function GrowthChart({ pet, measures, metric }: { pet: Pet; measures: Measure[]; metric: "kg" | "inches" }) {
  const pts = measures.filter((m) => m[metric] != null);
  if (pts.length < 2) return <p className="muted">Not enough measurements yet.</p>;
  const dogs = [...new Set(pts.map((m) => m.dog))].sort((a, b) => (a === pet.name ? 1 : b === pet.name ? -1 : a.localeCompare(b)));
  const t = (d: string) => new Date(`${d}T12:00:00Z`).getTime();
  const x0 = Math.min(...pts.map((m) => t(m.date)));
  const x1 = Math.max(...pts.map((m) => t(m.date)));
  const vals = pts.map((m) => (metric === "kg" ? Number(m.kg) * 2.20462 : Number(m.inches)));
  const y1 = Math.ceil(Math.max(...vals) / 5) * 5;
  const W = 340, H = 200, L = 34, B = 24, T = 8, R = 8;
  const X = (d: string) => L + ((t(d) - x0) / Math.max(1, x1 - x0)) * (W - L - R);
  const Y = (v: number) => T + (1 - v / y1) * (H - T - B);
  // Each dog keeps its own color, the same one it had in Tankside (slot 1-9; 9 is the ink color).
  const slots = (pet.extra?.colors ?? {}) as Record<string, number>;
  const litter = [pet.name, ...((pet.extra?.siblings as string[] | undefined) ?? [])];
  const used = new Set(Object.values(slots));
  const spare = [1, 2, 3, 4, 5, 6, 7, 8].filter((n) => !used.has(n));
  const slotOf = (dog: string) => slots[dog] ?? (dog === pet.name ? 9 : spare[(litter.indexOf(dog) + 8) % Math.max(1, spare.length)] ?? 8);
  const color = (dog: string) => `var(--dog${slotOf(dog)})`;
  const ticks = Array.from({ length: y1 / 5 + 1 }, (_, i) => i * 5).filter((v, i, a) => a.length <= 8 || i % 2 === 0);
  const months: string[] = [];
  for (let m = new Date(x0); m.getTime() <= x1; m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))) months.push(new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth(), 1)).toISOString().slice(0, 10));
  const unit = metric === "kg" ? "lb" : "in";
  const latest = (dog: string) => pts.filter((m) => m.dog === dog).at(-1);
  return (
    <figure style={{ margin: 0 }} className="stack">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${metric === "kg" ? "Weight" : "Height"} over time for ${dogs.join(", ")}`}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="var(--line)" />
            <text x={L - 6} y={Y(v) + 4} fontSize="10" textAnchor="end" fill="var(--muted)">
              {v}
            </text>
          </g>
        ))}
        {months.filter((d) => t(d) >= x0).map((d) => (
          <text key={d} x={X(d)} y={H - 6} fontSize="10" textAnchor="middle" fill="var(--muted)">
            {new Date(`${d}T12:00:00Z`).toLocaleString("en-US", { month: "short", timeZone: "UTC" })}
          </text>
        ))}
        {dogs.map((dog) => {
          const ms = pts.filter((m) => m.dog === dog);
          const v = (m: Measure) => (metric === "kg" ? Number(m.kg) * 2.20462 : Number(m.inches));
          const main = dog === pet.name;
          return (
            <g key={dog} opacity={main ? 1 : 0.6}>
              <polyline points={ms.map((m) => `${X(m.date)},${Y(v(m))}`).join(" ")} fill="none" stroke={color(dog)} strokeWidth={main ? 3 : 1.8} strokeLinejoin="round" />
              {main && ms.map((m) => <circle key={m.id} cx={X(m.date)} cy={Y(v(m))} r={3} fill={color(dog)} />)}
            </g>
          );
        })}
      </svg>
      <figcaption className="legend">
        {[...dogs].reverse().map((dog) => {
          const m = latest(dog);
          const v = m ? (metric === "kg" ? `${(Number(m.kg) * 2.20462).toFixed(1)} ${unit}` : `${m.inches}″`) : "";
          return (
            <span key={dog}>
              <i style={{ background: color(dog), border: 0, height: 4, width: 16, borderRadius: 2 }} />
              {dog}
              {pet.extra?.relations?.[dog] ? ` (${pet.extra.relations[dog]})` : ""} <span className="muted">{v}</span>
            </span>
          );
        })}
      </figcaption>
    </figure>
  );
}

// The latest few measurements as a list, notes included (some have a note and no number yet).
export function RecentMeasures({ measures, max = 8 }: { measures: Measure[]; max?: number }) {
  const rows = [...measures].sort((a, b) => b.date.localeCompare(a.date)).slice(0, max);
  if (!rows.length) return null;
  const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return (
    <ul className="measure-list">
      {rows.map((m) => {
        const bits = [m.kg != null ? `${(Number(m.kg) * 2.20462).toFixed(1)} lb` : "", m.inches != null ? `${m.inches}″` : ""].filter(Boolean).join(", ");
        return (
          <li key={m.id}>
            <span className="muted small">{day(m.date)}</span>
            <strong>{m.dog}</strong>
            <span>
              {bits}
              {bits && m.note ? " · " : ""}
              {m.note && <span className="muted">{m.note}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
