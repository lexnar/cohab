"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { sendNote, type NoteState } from "../../actions";

type Kind = "text" | "drawing" | "photo" | "coupon";
const KINDS: { k: Kind; label: string }[] = [
  { k: "text", label: "Write" },
  { k: "drawing", label: "Draw" },
  { k: "photo", label: "Photo" },
  { k: "coupon", label: "Coupon" },
];
const COUPONS = ["You pick dinner", "You pick the movie", "I'll do your next litter", "Back rub, any time", "Breakfast in bed"];
const COSTS = [
  { v: 0, label: "Right away" },
  { v: 2, label: "After a quick chore" },
  { v: 5, label: "After a couple of chores" },
  { v: 10, label: "After a big effort" },
];
const PENS = [
  { c: "#1f3b6b", name: "Navy" },
  { c: "#c2413a", name: "Red" },
  { c: "#2f8550", name: "Green" },
  { c: "#5b2d8e", name: "Purple" },
];

export function Composer({ people }: { people: { id: string; name: string }[] }) {
  const [kind, setKind] = useState<Kind>("text");
  const [state, action, pending] = useActionState<NoteState, FormData>(sendNote, {});
  const [cost, setCost] = useState(2);
  const [coupon, setCoupon] = useState(COUPONS[0]);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const pad = useRef<DrawPadHandle | null>(null);
  const to = people[0];

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set("kind", kind);
    fd.set("cost", String(cost));
    if (kind === "coupon") fd.set("body", coupon);
    if (kind === "drawing") {
      const blob = await pad.current?.toBlob();
      if (blob) fd.set("image", blob, "drawing.png");
    }
    if (kind === "photo" && photo) fd.set("image", photo, "photo.jpg");
    startTransition(() => action(fd));
  }

  return (
    <form onSubmit={submit} className="form">
      {people.length > 1 ? (
        <select name="to" className="field" aria-label="Who it's for">
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              For {p.name}
            </option>
          ))}
        </select>
      ) : (
        <input type="hidden" name="to" value={to.id} />
      )}
      <div className="chips" role="group" aria-label="What kind">
        {KINDS.map(({ k, label }) => (
          <button key={k} type="button" className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>
            {label}
          </button>
        ))}
      </div>

      {kind === "text" && <textarea name="body" className="field paper" style={{ minHeight: 200, fontSize: "1.7em" }} maxLength={1000} placeholder={`Hi ${to.name}…`} aria-label="Your note" />}

      {kind === "drawing" && (
        <>
          <DrawPad ref={pad} />
          <input name="body" className="field" maxLength={200} placeholder="Add a few words (optional)" aria-label="Words with the drawing" />
        </>
      )}

      {kind === "photo" && (
        <>
          <label className="btn outline">
            {photo ? "Pick a different photo" : "Pick a photo"}
            <input
              type="file"
              accept="image/*"
              className="sr"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const small = await shrink(f);
                setPhoto(small);
                setPhotoUrl(URL.createObjectURL(small));
              }}
            />
          </label>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photoUrl && <img src={photoUrl} alt="Your photo" style={{ width: "100%", borderRadius: 16 }} />}
          <input name="body" className="field" maxLength={200} placeholder="Add a few words (optional)" aria-label="Words with the photo" />
        </>
      )}

      {kind === "coupon" && (
        <div className="stack">
          <div className="chips">
            {COUPONS.map((c) => (
              <button key={c} type="button" className="chip" aria-pressed={coupon === c} onClick={() => setCoupon(c)}>
                {c}
              </button>
            ))}
          </div>
          <input className="field" value={coupon} onChange={(e) => setCoupon(e.target.value)} maxLength={120} aria-label="Coupon text" />
        </div>
      )}

      <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="label" style={{ marginBottom: 8 }}>
          {to.name} can open it
        </legend>
        <div className="chips">
          {COSTS.map((c) => (
            <button key={c.v} type="button" className="chip" aria-pressed={cost === c.v} onClick={() => setCost(c.v)}>
              {c.label}
            </button>
          ))}
        </div>
      </fieldset>

      {state.error && <p className="error">{state.error}</p>}
      <button type="submit" className="btn primary" disabled={pending}>
        {pending ? "Sending…" : `Send to ${people.length > 1 ? "them" : to.name}`}
      </button>
    </form>
  );
}

// Photos shrink to 1600px on the long side before upload, so they're quick to send.
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")?.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob((b) => res(b ?? file), "image/jpeg", 0.85));
  } catch {
    return file;
  }
}

// A finger-drawing pad: pens, eraser, undo.
type DrawPadHandle = { toBlob: () => Promise<Blob | null> };
function DrawPad({ ref }: { ref: React.RefObject<DrawPadHandle | null> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [pen, setPen] = useState(PENS[0].c);
  const [eraser, setEraser] = useState(false);
  const strokes = useRef<{ color: string; width: number; erase: boolean; pts: [number, number][] }[]>([]);
  const drawing = useRef(false);

  const redraw = () => {
    const cv = canvas.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (const s of strokes.current) {
      ctx.globalCompositeOperation = s.erase ? "destination-out" : "source-over";
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      s.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      if (s.pts.length === 1) ctx.lineTo(s.pts[0][0] + 0.1, s.pts[0][1]);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
  };

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const fit = () => {
      const r = cv.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      cv.width = Math.round(r.width * dpr);
      cv.height = Math.round(r.height * dpr);
      cv.getContext("2d")?.setTransform(dpr, 0, 0, dpr, 0, 0);
      redraw();
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  useEffect(() => {
    ref.current = {
      toBlob: () =>
        new Promise((res) => {
          const cv = canvas.current;
          if (!cv || !strokes.current.length) return res(null);
          // Flatten onto the paper color so the drawing looks the same when opened.
          const out = document.createElement("canvas");
          out.width = cv.width;
          out.height = cv.height;
          const ctx = out.getContext("2d");
          if (!ctx) return res(null);
          ctx.fillStyle = "#fffdf7";
          ctx.fillRect(0, 0, out.width, out.height);
          ctx.drawImage(cv, 0, 0);
          out.toBlob((b) => res(b), "image/png");
        }),
    };
  }, [ref]);

  const point = (e: React.PointerEvent): [number, number] => {
    const r = canvas.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  return (
    <div className="stack">
      <div className="canvas-wrap">
        <canvas
          ref={canvas}
          aria-label="Drawing area. Draw with your finger or mouse."
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drawing.current = true;
            strokes.current.push({ color: pen, width: eraser ? 22 : 4, erase: eraser, pts: [point(e)] });
            redraw();
          }}
          onPointerMove={(e) => {
            if (!drawing.current) return;
            strokes.current[strokes.current.length - 1].pts.push(point(e));
            redraw();
          }}
          onPointerUp={() => (drawing.current = false)}
          onPointerCancel={() => (drawing.current = false)}
        />
      </div>
      <div className="row wrap">
        {PENS.map((p) => (
          <button
            key={p.c}
            type="button"
            className="pen"
            style={{ background: p.c }}
            aria-label={`${p.name} pen`}
            aria-pressed={!eraser && pen === p.c}
            onClick={() => {
              setPen(p.c);
              setEraser(false);
            }}
          />
        ))}
        <span style={{ marginLeft: "auto" }} className="row">
          <button type="button" className="btn small" aria-pressed={eraser} onClick={() => setEraser((x) => !x)}>
            {eraser ? "Erasing" : "Eraser"}
          </button>
          <button
            type="button"
            className="btn small"
            onClick={() => {
              strokes.current.pop();
              redraw();
            }}
          >
            Undo
          </button>
        </span>
      </div>
    </div>
  );
}
