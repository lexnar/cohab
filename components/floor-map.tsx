import Link from "next/link";
import { roomLabel, type Floor, type Room } from "@/lib/home";
import { itemFill, itemStroke, type ItemRow } from "@/lib/furniture";
import { kindOf, markerColor, type MarkerRow } from "@/lib/markers";
import type { Heat } from "@/lib/value";

const HEAT_WORD: Record<Heat, string> = { calm: "Calm", little: "A little", most: "Most" };

// The floor plan, drawn to fit its box. Rooms are links; stairs, entry and roof are just
// drawn. With heat on, rooms are tinted and labeled in words too, never by color alone.
export function FloorMap({ floor, rooms, heat, selected, counts, markers, highlight, items }: { floor: Floor; rooms: Room[]; heat?: Record<string, Heat> | null; selected?: string; counts?: Record<string, number>; markers?: MarkerRow[]; highlight?: string; items?: ItemRow[] }) {
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  return (
    <div className="map" style={{ aspectRatio: `${floor.width} / ${floor.height}` }}>
      {/* Bigger spaces first, so a yard drawn around the house never covers it. */}
      {[...rooms].sort((a, b) => b.w * b.h - a.w * a.h).map((r) => {
        const style = { left: pct(r.x, floor.width), top: pct(r.y, floor.height), width: pct(r.w, floor.width), height: pct(r.h, floor.height) };
        if (r.kind !== "room") {
          // Spaces too narrow for a readable name (a counter, a staircase) show it on hover instead.
          const narrow = r.kind === "stairs" || r.w / floor.width < 0.09 || r.h / floor.height < 0.09;
          return (
            <div
              key={r.id}
              className={`rm ${r.kind === "roof" ? "roof" : r.kind === "stairs" ? `stairs ${r.w > r.h ? "across" : "down"}` : "quiet"}`}
              title={r.name || undefined}
              aria-label={r.name || undefined}
              style={{ ...style, justifyContent: "flex-end", alignItems: "center" }}
            >
              {!narrow && <span className="ht muted">{r.name}</span>}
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
      {/* Furniture and things with a real size: soft shapes; tappable when they open something. */}
      {items?.map((f) => {
        const style = { left: pct(f.x, floor.width), top: pct(f.y, floor.height), width: pct(f.w, floor.width), height: pct(f.h, floor.height), background: itemFill(f.kind), borderColor: itemStroke(f.kind) };
        const label = f.w / floor.width > 0.07 && f.h / floor.height > 0.025 ? <span>{f.label}</span> : null;
        return f.link ? (
          <Link key={f.id} href={f.link} className="item linked" style={style} title={f.label} aria-label={f.label}>
            {label}
          </Link>
        ) : (
          <div key={f.id} className="item" style={style} title={f.label || undefined}>
            {label}
          </div>
        );
      })}
      {markers?.map((m) => {
        const k = kindOf(m.kind);
        const on = highlight === m.id;
        return (
          <Link
            key={m.id}
            href={`/marker/${m.id}`}
            className="mk"
            title={m.label || k.label}
            aria-label={`${m.label || k.label} (${k.label})`}
            style={{ left: pct(Number(m.x), floor.width), top: pct(Number(m.y), floor.height), borderColor: markerColor(m.kind), transform: `translate(-50%, -50%) scale(${on ? 1.35 : 1})` }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={markerColor(m.kind)} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d={k.path} />
            </svg>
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
