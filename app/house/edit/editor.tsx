"use client";

import Link from "next/link";
import { startTransition, useActionState, useCallback, useEffect, useRef, useState } from "react";
import { saveFloorLayout, type LayoutState } from "../../actions";
import { MARKER_KINDS, kindOf, markerColor, type Target } from "@/lib/markers";
import { CopyButton } from "@/components/client";

type Room = { id?: string; key: string; number: number | null; name: string; kind: string; x: number; y: number; w: number; h: number };
type Marker = { id?: string; key: string; kind: string; label: string; notes: string; target: string; x: number; y: number };
type Floor = { id: string; name: string; width: number; height: number };
type Sel = { type: "room" | "marker"; key: string } | null;
type Drag = { key: string; mode: "move" | "n" | "s" | "e" | "w" | "se" | "marker"; sx: number; sy: number; orig: { x: number; y: number; w: number; h: number } } | null;
type Layout = { floor: Floor; rooms: Room[]; markers: Marker[] };

const GRID = 5;
const SNAP = 8;
const MIN = 20;
const snap = (v: number) => Math.round(v / GRID) * GRID;
let seq = 0;
const newKey = () => `new-${Date.now()}-${seq++}`;

// The floor plan editor: drag rooms to move them, drag their edges to resize, snap walls to
// line up, add and remove rooms, and drop markers for cameras, switches, the water shutoff…
export function FloorEditor({ initial, back, targets, origin }: { initial: Layout; back: string; targets: Target[]; origin: string }) {
  const [layout, setLayout] = useState<Layout>(initial);
  const [history, setHistory] = useState<Layout[]>([]);
  const [sel, setSel] = useState<Sel>(null);
  const [palette, setPalette] = useState(false);
  const drag = useRef<Drag>(null);
  const before = useRef<Layout | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [state, action, pending] = useActionState<LayoutState, FormData>(saveFloorLayout, {});
  const { floor, rooms, markers } = layout;

  const commit = useCallback((next: Layout, snapshot = layout) => {
    setHistory((h) => [...h.slice(-40), snapshot]);
    setLayout(next);
  }, [layout]);
  const undo = () => {
    setHistory((h) => {
      if (!h.length) return h;
      setLayout(h[h.length - 1]);
      return h.slice(0, -1);
    });
  };

  // Warn before leaving with unsaved changes.
  const dirty = history.length > 0;
  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      if (dirty && !pending) e.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty, pending]);

  const toSvg = (e: React.PointerEvent) => {
    const el = svg.current!;
    const pt = el.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(el.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  };

  // Line an edge up with any other room's edge nearby, so walls meet cleanly.
  const snapEdge = (v: number, axis: "x" | "y", skip: string) => {
    let best = snap(v);
    let dist = SNAP;
    for (const r of rooms) {
      if (r.key === skip) continue;
      const edges = axis === "x" ? [r.x, r.x + r.w, r.x + r.w - 3, r.x + 3] : [r.y, r.y + r.h, r.y + r.h - 3, r.y + 3];
      for (const ed of edges) {
        if (Math.abs(ed - v) < dist) {
          dist = Math.abs(ed - v);
          best = ed;
        }
      }
    }
    const bounds = axis === "x" ? [0, floor.width] : [0, floor.height];
    for (const b of bounds) if (Math.abs(b - v) < dist) best = b;
    return best;
  };

  const start = (e: React.PointerEvent, key: string, mode: NonNullable<Drag>["mode"]) => {
    e.stopPropagation();
    try {
      (e.target as Element).setPointerCapture?.(e.pointerId);
    } catch {
      /* some browsers refuse capture for synthetic or ended pointers; dragging still works */
    }
    const p = toSvg(e);
    const r = rooms.find((x) => x.key === key);
    const m = markers.find((x) => x.key === key);
    const orig = r ? { x: r.x, y: r.y, w: r.w, h: r.h } : { x: m!.x, y: m!.y, w: 0, h: 0 };
    drag.current = { key, mode, sx: p.x, sy: p.y, orig };
    before.current = layout;
    setSel({ type: mode === "marker" ? "marker" : "room", key });
  };

  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = toSvg(e);
    const dx = p.x - d.sx;
    const dy = p.y - d.sy;
    const o = d.orig;
    if (d.mode === "marker") {
      const x = Math.min(floor.width, Math.max(0, Math.round(o.x + dx)));
      const y = Math.min(floor.height, Math.max(0, Math.round(o.y + dy)));
      setLayout((L) => ({ ...L, markers: L.markers.map((m) => (m.key === d.key ? { ...m, x, y } : m)) }));
      return;
    }
    let { x, y, w, h } = o;
    if (d.mode === "move") {
      x = snapEdge(o.x + dx, "x", d.key);
      // If the right edge is closer to a wall, line that up instead.
      const xr = snapEdge(o.x + dx + o.w, "x", d.key) - o.w;
      if (Math.abs(xr - (o.x + dx)) < Math.abs(x - (o.x + dx))) x = xr;
      y = snapEdge(o.y + dy, "y", d.key);
      const yb = snapEdge(o.y + dy + o.h, "y", d.key) - o.h;
      if (Math.abs(yb - (o.y + dy)) < Math.abs(y - (o.y + dy))) y = yb;
      x = Math.max(0, Math.min(floor.width - w, x));
      y = Math.max(0, Math.min(floor.height - h, y));
    }
    if (d.mode === "e" || d.mode === "se") w = Math.max(MIN, snapEdge(o.x + o.w + dx, "x", d.key) - o.x);
    if (d.mode === "s" || d.mode === "se") h = Math.max(MIN, snapEdge(o.y + o.h + dy, "y", d.key) - o.y);
    if (d.mode === "w") {
      const nx = Math.min(o.x + o.w - MIN, snapEdge(o.x + dx, "x", d.key));
      w = o.w + (o.x - nx);
      x = nx;
    }
    if (d.mode === "n") {
      const ny = Math.min(o.y + o.h - MIN, snapEdge(o.y + dy, "y", d.key));
      h = o.h + (o.y - ny);
      y = ny;
    }
    w = Math.min(w, floor.width - x);
    h = Math.min(h, floor.height - y);
    setLayout((L) => ({ ...L, rooms: L.rooms.map((r) => (r.key === d.key ? { ...r, x, y, w, h } : r)) }));
  };

  const end = () => {
    if (drag.current && before.current && before.current !== layout) setHistory((h) => [...h.slice(-40), before.current!]);
    drag.current = null;
    before.current = null;
  };

  const selRoom = sel?.type === "room" ? rooms.find((r) => r.key === sel.key) : null;
  const selMarker = sel?.type === "marker" ? markers.find((m) => m.key === sel.key) : null;
  const patchRoom = (key: string, p: Partial<Room>) => commit({ ...layout, rooms: rooms.map((r) => (r.key === key ? { ...r, ...p } : r)) });
  const patchMarker = (key: string, p: Partial<Marker>) => commit({ ...layout, markers: markers.map((m) => (m.key === key ? { ...m, ...p } : m)) });

  const addRoom = () => {
    const key = newKey();
    const w = 80;
    const h = 60;
    commit({ ...layout, rooms: [...rooms, { key, number: null, name: "New room", kind: "room", x: snap((floor.width - w) / 2), y: snap((floor.height - h) / 2), w, h }] });
    setSel({ type: "room", key });
  };
  const addMarker = (kind: string) => {
    const key = newKey();
    const at = selRoom ? { x: selRoom.x + selRoom.w / 2, y: selRoom.y + selRoom.h / 2 } : { x: floor.width / 2, y: floor.height / 2 };
    commit({ ...layout, markers: [...markers, { key, kind, label: kindOf(kind).label, notes: "", target: "", x: Math.round(at.x), y: Math.round(at.y) }] });
    setSel({ type: "marker", key });
    setPalette(false);
  };
  const remove = () => {
    if (!sel) return;
    if (sel.type === "room") commit({ ...layout, rooms: rooms.filter((r) => r.key !== sel.key) });
    else commit({ ...layout, markers: markers.filter((m) => m.key !== sel.key) });
    setSel(null);
  };

  const save = () => {
    const fd = new FormData();
    fd.set("layout", JSON.stringify(layout));
    fd.set("back", back);
    startTransition(() => action(fd));
  };

  const handle = 7;
  const R = Math.max(9, floor.width / 32);

  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="row wrap" style={{ gap: 8 }}>
        <button type="button" className="btn small" onClick={addRoom}>
          Add a room
        </button>
        <button type="button" className="btn small" onClick={() => setPalette((p) => !p)} aria-expanded={palette}>
          Mark something
        </button>
        <button type="button" className="btn small" onClick={undo} disabled={!history.length}>
          Undo
        </button>
        <span style={{ marginLeft: "auto" }} className="row">
          <Link href={back} className="btn small">
            Cancel
          </Link>
          <button type="button" className="btn small primary" onClick={save} disabled={pending} aria-busy={pending}>
            {pending ? "Saving…" : "Save"}
          </button>
        </span>
      </div>
      {state.error && <p className="error">{state.error}</p>}

      {palette && (
        <div className="card" role="group" aria-label="What to mark">
          <span className="small muted">{selRoom ? `Goes in ${selRoom.name || "the selected room"}. Drag it to where it really is.` : "Lands in the middle. Drag it to where it really is."}</span>
          <div className="markergrid">
            {MARKER_KINDS.map((k) => (
              <button key={k.kind} type="button" className="btn small" style={{ justifyContent: "flex-start", gap: 8 }} onClick={() => addMarker(k.kind)}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={markerColor(k.kind)} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d={k.path} />
                </svg>
                {k.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="editor-canvas">
        <svg
          ref={svg}
          viewBox={`-8 -8 ${floor.width + 16} ${floor.height + 16}`}
          width="100%"
          style={{ display: "block", touchAction: "none", userSelect: "none" }}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onPointerDown={() => setSel(null)}
          role="application"
          aria-label="Floor plan editor. Drag rooms to move them, drag their edges to resize."
        >
          <defs>
            <pattern id="grid" width={GRID * 4} height={GRID * 4} patternUnits="userSpaceOnUse">
              <path d={`M ${GRID * 4} 0 L 0 0 0 ${GRID * 4}`} fill="none" stroke="var(--line)" strokeWidth={0.6} />
            </pattern>
          </defs>
          <rect x={0} y={0} width={floor.width} height={floor.height} fill="url(#grid)" stroke="var(--line)" strokeDasharray="4 4" />
          {[...rooms].sort((a, b) => b.w * b.h - a.w * a.h).map((r) => {
            const on = sel?.type === "room" && sel.key === r.key;
            return (
              <g key={r.key}>
                <rect
                  x={r.x}
                  y={r.y}
                  width={r.w}
                  height={r.h}
                  fill={r.kind === "room" ? "var(--surface)" : "var(--soft)"}
                  stroke={on ? "var(--accent)" : "var(--ink)"}
                  strokeWidth={on ? 4 : 3}
                  style={{ cursor: "move" }}
                  onPointerDown={(e) => start(e, r.key, "move")}
                />
                <text x={r.x + 6} y={r.y + 16} fontSize={12} fontWeight={700} fill="var(--ink)" pointerEvents="none">
                  {r.name || (r.number != null ? `Room ${r.number}` : "")}
                </text>
                {on && (
                  <>
                    <rect x={r.x + r.w / 2 - 14} y={r.y - handle / 2} width={28} height={handle} rx={3} fill="var(--accent)" style={{ cursor: "ns-resize" }} onPointerDown={(e) => start(e, r.key, "n")} />
                    <rect x={r.x + r.w / 2 - 14} y={r.y + r.h - handle / 2} width={28} height={handle} rx={3} fill="var(--accent)" style={{ cursor: "ns-resize" }} onPointerDown={(e) => start(e, r.key, "s")} />
                    <rect x={r.x - handle / 2} y={r.y + r.h / 2 - 14} width={handle} height={28} rx={3} fill="var(--accent)" style={{ cursor: "ew-resize" }} onPointerDown={(e) => start(e, r.key, "w")} />
                    <rect x={r.x + r.w - handle / 2} y={r.y + r.h / 2 - 14} width={handle} height={28} rx={3} fill="var(--accent)" style={{ cursor: "ew-resize" }} onPointerDown={(e) => start(e, r.key, "e")} />
                    <circle cx={r.x + r.w} cy={r.y + r.h} r={handle} fill="var(--accent)" style={{ cursor: "nwse-resize" }} onPointerDown={(e) => start(e, r.key, "se")} />
                  </>
                )}
              </g>
            );
          })}
          {markers.map((m) => {
            const k = kindOf(m.kind);
            const on = sel?.type === "marker" && sel.key === m.key;
            const s = (R * 1.4) / 24;
            return (
              <g key={m.key} transform={`translate(${m.x} ${m.y})`} style={{ cursor: "grab" }} onPointerDown={(e) => start(e, m.key, "marker")}>
                <circle r={R + (on ? 3 : 0)} fill="var(--surface)" stroke={on ? "var(--accent)" : markerColor(m.kind)} strokeWidth={on ? 3.5 : 2.5} />
                <path d={k.path} transform={`translate(${-12 * s} ${-12 * s}) scale(${s})`} fill="none" stroke={markerColor(m.kind)} strokeWidth={(2 / s) * 0.8} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
              </g>
            );
          })}
        </svg>
      </div>

      {selRoom && (
        <div className="card form">
          <label className="label" htmlFor="ed-name">
            Room name
          </label>
          <input id="ed-name" className="field" value={selRoom.name} maxLength={40} placeholder={selRoom.number != null ? `Room ${selRoom.number}` : "Name"} onChange={(e) => setLayout((L) => ({ ...L, rooms: L.rooms.map((r) => (r.key === selRoom.key ? { ...r, name: e.target.value } : r)) }))} onBlur={() => setHistory((h) => [...h.slice(-40), layout])} />
          <label className="label" htmlFor="ed-kind">
            What it is
          </label>
          <select id="ed-kind" className="field" value={selRoom.kind} onChange={(e) => patchRoom(selRoom.key, { kind: e.target.value })}>
            <option value="room">A room (can have chores)</option>
            <option value="stairs">Stairs or hallway</option>
            <option value="entry">Entry</option>
            <option value="roof">Roof or outside</option>
          </select>
          <p className="small muted">Drag the room to move it. Drag the colored handles to resize. Walls snap to line up with their neighbors.</p>
          <button type="button" className="link" style={{ alignSelf: "flex-start" }} onClick={remove}>
            Remove this room
          </button>
        </div>
      )}

      {selMarker && (
        <div className="card form">
          <label className="label" htmlFor="mk-kind">
            What it is
          </label>
          <select id="mk-kind" className="field" value={selMarker.kind} onChange={(e) => patchMarker(selMarker.key, { kind: e.target.value })}>
            {MARKER_KINDS.map((k) => (
              <option key={k.kind} value={k.kind}>
                {k.label}
              </option>
            ))}
          </select>
          <label className="label" htmlFor="mk-label">
            Name
          </label>
          <input id="mk-label" className="field" value={selMarker.label} maxLength={60} onChange={(e) => setLayout((L) => ({ ...L, markers: L.markers.map((m) => (m.key === selMarker.key ? { ...m, label: e.target.value } : m)) }))} onBlur={() => setHistory((h) => [...h.slice(-40), layout])} />
          {selMarker.kind === "nfc" && (
            <>
              <label className="label" htmlFor="mk-target">
                Tapping the tag opens
              </label>
              <select id="mk-target" className="field" value={selMarker.target} onChange={(e) => patchMarker(selMarker.key, { target: e.target.value })}>
                <option value="">Just this marker&rsquo;s notes</option>
                {targets.map((t) => (
                  <option key={t.href} value={t.href}>
                    {t.label}
                  </option>
                ))}
              </select>
              {selMarker.id ? (
                <div className="stack" style={{ gap: 6 }}>
                  <span className="small muted">Write this address onto the tag (with an app like NFC Tools, &ldquo;Add a record → URL&rdquo;):</span>
                  <div className="row wrap">
                    <code style={{ fontSize: 13, overflowWrap: "anywhere" }}>{`${origin}/t/${selMarker.id}`}</code>
                    <CopyButton text={`${origin}/t/${selMarker.id}`} label="Copy" />
                  </div>
                  <span className="small muted">You can change what it opens anytime without rewriting the tag.</span>
                </div>
              ) : (
                <span className="small muted">Save first, then the tag&rsquo;s address shows here.</span>
              )}
            </>
          )}
          <label className="label" htmlFor="mk-notes">
            Notes (for you, or for a sitter)
          </label>
          <textarea id="mk-notes" className="field" value={selMarker.notes} maxLength={1000} placeholder="e.g. Turn clockwise to shut off. Key is on the hook by the door." onChange={(e) => setLayout((L) => ({ ...L, markers: L.markers.map((m) => (m.key === selMarker.key ? { ...m, notes: e.target.value } : m)) }))} onBlur={() => setHistory((h) => [...h.slice(-40), layout])} />
          <button type="button" className="link" style={{ alignSelf: "flex-start" }} onClick={remove}>
            Remove this marker
          </button>
        </div>
      )}

      <details className="card">
        <summary className="link">Floor name and size</summary>
        <div className="form" style={{ marginTop: 8 }}>
          <input className="field" value={floor.name} maxLength={40} aria-label="Floor name" onChange={(e) => commit({ ...layout, floor: { ...floor, name: e.target.value } })} />
          <div className="row">
            <label className="label" style={{ flex: 1 }}>
              Width
              <input className="field" type="number" min={100} max={1000} step={10} value={floor.width} onChange={(e) => commit({ ...layout, floor: { ...floor, width: Math.max(100, Math.min(1000, Number(e.target.value) || floor.width)) } })} />
            </label>
            <label className="label" style={{ flex: 1 }}>
              Depth
              <input className="field" type="number" min={100} max={1000} step={10} value={floor.height} onChange={(e) => commit({ ...layout, floor: { ...floor, height: Math.max(100, Math.min(1000, Number(e.target.value) || floor.height)) } })} />
            </label>
          </div>
        </div>
      </details>
    </div>
  );
}
