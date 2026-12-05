import Link from "next/link";
import { roomLabel, type Floor, type Room } from "@/lib/home";
import type { Heat } from "@/lib/value";

const HEAT_WORD: Record<Heat, string> = { calm: "Calm", little: "A little", most: "Most" };

// The floor plan, drawn to fit its box. Rooms are links; stairs, entry and roof are just
// drawn. With heat on, rooms are tinted and labeled in words too, never by color alone.
export function FloorMap({ floor, rooms, heat, selected, counts }: { floor: Floor; rooms: Room[]; heat?: Record<string, Heat> | null; selected?: string; counts?: Record<string, number> }) {
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  return (
    <div className="map" style={{ aspectRatio: `${floor.width} / ${floor.height}` }}>
      {rooms.map((r) => {
        const style = { left: pct(r.x, floor.width), top: pct(r.y, floor.height), width: pct(r.w, floor.width), height: pct(r.h, floor.height) };
        if (r.kind !== "room") {
          return (
            <div key={r.id} className={`rm ${r.kind === "roof" ? "roof" : "quiet"}`} style={{ ...style, justifyContent: "flex-end", alignItems: "center" }}>
              <span className="ht muted">{r.name}</span>
            </div>
          );
        }
        const h = heat?.[r.id] ?? "calm";
        const n = counts?.[r.id] ?? 0;
        return (
          <Link key={r.id} href={`/room/${r.id}`} className={`rm ${heat ? h : ""}${selected === r.id ? " sel" : ""}`} style={style}>
            <span className="row" style={{ gap: 6 }}>
              {r.number != null && !r.name && <span className="n">{r.number}</span>}
              {r.name && <span className="nm">{r.name}</span>}
            </span>
            {heat ? <span className="ht">{HEAT_WORD[h]}</span> : n > 0 ? <span className="ht">{n} waiting</span> : null}
            {!r.name && <span className="ht muted">Tap to name</span>}
          </Link>
        );
      })}
    </div>
  );
}

export function HeatLegend() {
  return (
    <div className="legend" aria-label="Heat key">
      <span>
        <i style={{ background: "var(--surface)" }} />
        Calm
      </span>
      <span>
        <i style={{ background: "var(--heat-little)" }} />A little
      </span>
      <span>
        <i style={{ background: "var(--heat-most)" }} />
        Most
      </span>
    </div>
  );
}

export const labelFor = roomLabel;
