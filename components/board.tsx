"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { clearBoard, saveBoard, saveBoardCopy } from "@/app/board-actions";

const W = 1600;
const H = 1000;
const PAPER = "#fffdf7";
const PENS = [
  { c: "#1d2433", name: "Black" },
  { c: "#c2413a", name: "Red" },
  { c: "#1f5fbf", name: "Blue" },
  { c: "#2f8550", name: "Green" },
  { c: "#7a3fb0", name: "Purple" },
  { c: "#d9822b", name: "Orange" },
];
type Stroke = { color: string; width: number; erase: boolean; pts: [number, number][] };
type Status = "" | "saving" | "saved" | "updated" | "error";

// One shared whiteboard. It saves itself a moment after you stop drawing, and picks up the
// other person's changes on its own. Clear wipes it (a copy is kept); Save keeps one for good.
export function Board({ initialUrl, initialAt }: { initialUrl: string | null; initialAt: string | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const base = useRef<HTMLImageElement | null>(null);
  const strokes = useRef<Stroke[]>([]);
  const drawing = useRef(false);
  const dirty = useRef(false);
  const known = useRef<string | null>(initialAt);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // If what's up couldn't be loaded, never save over it.
  const blocked = useRef(false);
  const [pen, setPen] = useState(PENS[0].c);
  const [thick, setThick] = useState(false);
  const [eraser, setEraser] = useState(false);
  const [status, setStatus] = useState<Status>("");
  const [sure, setSure] = useState(false);
  const [note, setNote] = useState("");

  const redraw = useCallback(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, W, H);
    if (base.current) ctx.drawImage(base.current, 0, 0, W, H);
    for (const s of strokes.current) {
      ctx.strokeStyle = s.erase ? PAPER : s.color;
      ctx.lineWidth = s.width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      s.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      if (s.pts.length === 1) ctx.lineTo(s.pts[0][0] + 0.1, s.pts[0][1]);
      ctx.stroke();
    }
  }, []);

  const loadBase = useCallback(
    (url: string | null) =>
      new Promise<void>((res) => {
        if (!url) {
          base.current = null;
          blocked.current = false;
          redraw();
          return res();
        }
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
          base.current = img;
          blocked.current = false;
          redraw();
          res();
        };
        img.onerror = () => {
          blocked.current = true;
          setNote("Couldn't load what's on the board. Reload the page before drawing, so nothing gets drawn over.");
          res();
        };
        img.src = url;
      }),
    [redraw],
  );

  useEffect(() => {
    loadBase(initialUrl);
  }, [initialUrl, loadBase]);

  const save = useCallback(async () => {
    const cv = canvas.current;
    if (!cv || !dirty.current) return;
    if (blocked.current) {
      setStatus("error");
      setNote("Not saved: what's on the board didn't load. Reload the page, then draw again.");
      return;
    }
    setStatus("saving");
    let r: Awaited<ReturnType<typeof saveBoard>>;
    try {
      const blob = await new Promise<Blob | null>((res, rej) => {
        try {
          cv.toBlob(res, "image/png");
        } catch (e) {
          rej(e);
        }
      });
      if (!blob) return setStatus("error");
      const fd = new FormData();
      fd.set("image", blob, "board.png");
      r = await saveBoard(fd);
    } catch (e) {
      console.error("board save failed", e);
      setStatus("error");
      return;
    }
    if (r.error) {
      setStatus("error");
      setNote(r.error);
      return;
    }
    dirty.current = false;
    known.current = r.updated_at ?? known.current;
    setStatus("saved");
    setNote("");
  }, []);

  const soon = useCallback(() => {
    dirty.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(save, 1500);
  }, [save]);

  // Pick up changes made on another screen, when nothing here is waiting to save.
  useEffect(() => {
    const t = setInterval(async () => {
      if (drawing.current || dirty.current || document.hidden) return;
      try {
        const r = await fetch("/api/board", { cache: "no-store" });
        if (!r.ok) return;
        const b = (await r.json()) as { updated_at: string | null; url: string | null };
        if (b.updated_at === known.current) return;
        known.current = b.updated_at;
        strokes.current = [];
        await loadBase(b.url);
        setStatus("updated");
      } catch {
        // Offline for a moment; try again next round.
      }
    }, 8000);
    return () => clearInterval(t);
  }, [loadBase]);

  const point = (e: React.PointerEvent): [number, number] => {
    const r = canvas.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
  };

  return (
    <div className="stack board">
      <div className="board-wrap">
        <canvas
          ref={canvas}
          width={W}
          height={H}
          aria-label="The board. Draw with your finger, a stylus or the mouse."
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drawing.current = true;
            setSure(false);
            if (timer.current) clearTimeout(timer.current);
            strokes.current.push({ color: pen, width: eraser ? 60 : thick ? 16 : 6, erase: eraser, pts: [point(e)] });
            redraw();
          }}
          onPointerMove={(e) => {
            if (!drawing.current) return;
            strokes.current[strokes.current.length - 1].pts.push(point(e));
            redraw();
          }}
          onPointerUp={() => {
            drawing.current = false;
            soon();
          }}
          onPointerCancel={() => {
            drawing.current = false;
            soon();
          }}
        />
      </div>

      <div className="row wrap board-tools">
        {PENS.map((p) => (
          <button
            key={p.c}
            type="button"
            className="pen"
            style={{ background: p.c }}
            aria-label={`${p.name} marker`}
            aria-pressed={!eraser && pen === p.c}
            onClick={() => {
              setPen(p.c);
              setEraser(false);
            }}
          />
        ))}
        <button type="button" className="btn small" aria-pressed={thick} onClick={() => setThick((x) => !x)}>
          {thick ? "Thick" : "Thin"}
        </button>
        <button type="button" className="btn small" aria-pressed={eraser} onClick={() => setEraser((x) => !x)}>
          {eraser ? "Erasing" : "Eraser"}
        </button>
        <button
          type="button"
          className="btn small"
          onClick={() => {
            if (!strokes.current.length) return;
            strokes.current.pop();
            redraw();
            soon();
          }}
        >
          Undo
        </button>
        <span className="row wrap" style={{ marginLeft: "auto", gap: 8 }}>
          <button
            type="button"
            className="btn small"
            onClick={async () => {
              if (dirty.current) await save();
              const r = await saveBoardCopy();
              setNote(r.error ?? "Saved a copy. It's under Saved boards.");
            }}
          >
            Save a copy
          </button>
          {sure ? (
            <>
              <button
                type="button"
                className="btn small primary"
                onClick={async () => {
                  if (timer.current) clearTimeout(timer.current);
                  dirty.current = false;
                  await clearBoard();
                  known.current = null;
                  strokes.current = [];
                  base.current = null;
                  redraw();
                  setSure(false);
                  setStatus("");
                  setNote("Cleared. What was on it is kept under Saved boards for 30 days.");
                }}
              >
                Yes, clear it
              </button>
              <button type="button" className="link small" onClick={() => setSure(false)}>
                Keep it
              </button>
            </>
          ) : (
            <button type="button" className="btn small" onClick={() => setSure(true)}>
              Clear
            </button>
          )}
        </span>
      </div>
      <div className="row wrap between small">
        <span className="muted" role="status">
          {note || (status === "saving" ? "Saving…" : status === "saved" ? "Saved. It stays up until someone clears it." : status === "updated" ? "Updated with the latest from the other screen." : status === "error" ? "Didn't save. It'll try again when you draw." : "Draw anything. It saves itself.")}
        </span>
        <Link className="link" href="/board/saved">
          Saved boards
        </Link>
      </div>
    </div>
  );
}

// The board on Home: a glance at what's up, and the way in.
export function BoardGlance({ initialUrl, initialAt }: { initialUrl: string | null; initialAt: string | null }) {
  const [url, setUrl] = useState(initialUrl);
  const at = useRef(initialAt);
  useEffect(() => {
    const t = setInterval(async () => {
      if (document.hidden) return;
      try {
        const r = await fetch("/api/board", { cache: "no-store" });
        if (!r.ok) return;
        const b = (await r.json()) as { updated_at: string | null; url: string | null };
        if (b.updated_at !== at.current) {
          at.current = b.updated_at;
          setUrl(b.url);
        }
      } catch {
        // Try again next round.
      }
    }, 20000);
    return () => clearInterval(t);
  }, []);
  return (
    <Link href="/board" className="card board-glance" style={{ color: "inherit", textDecoration: "none" }}>
      <div className="row between">
        <h2 style={{ margin: 0 }}>The board</h2>
        <span className="link small">{url ? "Open" : "Leave a note"}</span>
      </div>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="What's on the board" />
      ) : (
        <p className="muted small" style={{ margin: 0 }}>Nothing up right now. Tap to draw or write something for each other.</p>
      )}
    </Link>
  );
}
