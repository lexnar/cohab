"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

// A simple open hand, for signs that don't have a photo or clip yet.
export function HandGlyph({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12" />
      <path d="M11 11.5V4a1.5 1.5 0 0 1 3 0v7.5" />
      <path d="M14 11.5V5.5a1.5 1.5 0 0 1 3 0V13" />
      <path d="M17 10.5a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-7 7h-1a7 7 0 0 1-5.6-2.8L3.3 16a1.6 1.6 0 0 1 2.4-2.1L8 16" />
    </svg>
  );
}

// The photo or clip. Clips loop without sound, like a moving picture of the sign.
export function SignMedia({ url, kind, size, rounded = 14 }: { url: string | null; kind: "photo" | "clip" | null; size?: number; rounded?: number }) {
  const box: React.CSSProperties = size
    ? { width: size, height: size, borderRadius: rounded, objectFit: "cover", flexShrink: 0, background: "var(--line)" }
    : { width: "100%", maxHeight: 420, borderRadius: rounded, objectFit: "contain", background: "var(--line)" };
  // With a picture, thumbnails keep its full shape (no cropping): same height, as wide as it is.
  const thumb: React.CSSProperties = { height: size, width: "auto", maxWidth: "100%", borderRadius: rounded, objectFit: "contain", flexShrink: 0, background: "var(--line)" };
  if (!url) {
    return (
      <span className="center muted" style={{ ...box, display: "grid", placeItems: "center", height: size ?? 160 }} aria-hidden>
        <HandGlyph size={size ? Math.round(size * 0.5) : 48} />
      </span>
    );
  }
  if (kind === "clip") return <video src={url} style={size ? thumb : box} muted loop playsInline autoPlay={!size} controls={!size} preload="metadata" aria-label="Clip of the sign" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="Photo of the sign" style={size ? thumb : box} />;
}

// Photos shrink to 1600px on the long side, so they're quick to load.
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

const MAX_CLIP = 40 * 1024 * 1024;

// Record or pick a clip, or take a photo. It uploads right away (straight to storage, so a
// clip doesn't have to squeeze through the server) and the form just carries where it went.
export function MediaPicker({ homeId, url, kind }: { homeId: string; url?: string | null; kind?: "photo" | "clip" | null }) {
  const [preview, setPreview] = useState<{ url: string; kind: "photo" | "clip" } | null>(url && kind ? { url, kind } : null);
  const [path, setPath] = useState("");
  const [mediaKind, setMediaKind] = useState<"photo" | "clip">(kind ?? "photo");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [cleared, setCleared] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);

  // Don't let the form save while a clip is still on its way up.
  useEffect(() => {
    const form = wrap.current?.closest("form");
    if (!form) return;
    const hold = (e: Event) => {
      if (!busyRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      setMsg("Still uploading. It'll be a moment.");
    };
    form.addEventListener("submit", hold, true);
    return () => form.removeEventListener("submit", hold, true);
  }, []);

  async function pick(file: File | undefined) {
    if (!file) return;
    const isClip = file.type.startsWith("video/");
    // GIFs (like the ones on sign sites) go up as they are: shrinking would freeze them on one frame.
    const isGif = file.type === "image/gif";
    if ((isClip || isGif) && file.size > MAX_CLIP) {
      setMsg(isGif ? "That GIF is too big. Try a shorter or smaller one." : "That clip is a bit long. A few seconds is plenty: try 5 to 10.");
      return;
    }
    setMsg("");
    setBusy(true);
    busyRef.current = true;
    setPreview({ url: URL.createObjectURL(file), kind: isClip ? "clip" : "photo" });
    try {
      const body = isClip || isGif ? file : await shrink(file);
      const ext = isClip ? (file.type === "video/quicktime" ? "mov" : file.type === "video/webm" ? "webm" : "mp4") : isGif ? "gif" : "jpg";
      const p = `${homeId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await createClient()
        .storage.from("signs")
        .upload(p, body, { contentType: isClip ? file.type || "video/mp4" : isGif ? "image/gif" : "image/jpeg" });
      if (error) throw error;
      setPath(p);
      setMediaKind(isClip ? "clip" : "photo");
      setCleared(false);
    } catch {
      setPreview(url && kind ? { url, kind } : null);
      setMsg("That didn't upload. Check the connection and try again.");
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  }

  return (
    <div ref={wrap} className="stack" style={{ gap: 8 }}>
      <span className="label">Show how (a few seconds of video, or a photo)</span>
      {preview && !cleared && <SignMedia url={preview.url} kind={preview.kind} />}
      <div className="row wrap" style={{ gap: 8 }}>
        <label className="btn outline small">
          {preview && !cleared ? "New clip" : "Record or pick a clip"}
          <input type="file" accept="video/*" capture="user" className="sr" onChange={(e) => pick(e.target.files?.[0])} disabled={busy} />
        </label>
        <label className="btn outline small">
          Photo or GIF
          <input type="file" accept="image/*" className="sr" onChange={(e) => pick(e.target.files?.[0])} disabled={busy} />
        </label>
        {preview && !cleared && !busy && (
          <button
            type="button"
            className="btn small"
            onClick={() => {
              setCleared(true);
              setPath("");
            }}
          >
            Remove
          </button>
        )}
      </div>
      {busy && <span className="small muted">Uploading…</span>}
      {msg && <span className="small error">{msg}</span>}
      <input type="hidden" name="media_path" value={path} />
      <input type="hidden" name="media_kind" value={mediaKind} />
      {cleared && <input type="hidden" name="clear_media" value="on" />}
    </div>
  );
}

// Flashcards, a few at a time. Either way round: see the sign and name it, or see the word
// and make the sign yourself.
export type Card = { id: string; meaning: string; how: string; asl_word: string; url: string | null; kind: "photo" | "clip" | null };
const ROUND = 5;

export function Practice({ cards, back }: { cards: Card[]; back: string }) {
  const [order, setOrder] = useState<Card[]>([]);
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  const [resting, setResting] = useState(false);
  const [mode, setMode] = useState<"see" | "make">("see");
  const shuffle = () => setOrder([...cards].sort(() => Math.random() - 0.5));

  // Shuffle after the page loads, so the server and browser agree on the first paint.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrder([...cards].sort(() => Math.random() - 0.5));
  }, [cards]);

  if (!cards.length) {
    return <p className="muted">Nothing to practice yet. Signs with a clip, photo or description show up here.</p>;
  }
  if (!order.length) return <p className="muted">Shuffling…</p>;

  if (resting || i >= order.length) {
    const more = i < order.length;
    const done = i % ROUND === 0 ? ROUND : i % ROUND;
    return (
      <div className="card stack" style={{ alignItems: "center", textAlign: "center" }}>
        <h2>That&rsquo;s {done}. Nice.</h2>
        <div className="row wrap" style={{ gap: 8, justifyContent: "center" }}>
          <button
            type="button"
            className="btn outline"
            onClick={() => {
              if (!more) {
                shuffle();
                setI(0);
              }
              setResting(false);
            }}
          >
            {more ? "A few more" : "Go again"}
          </button>
          <Link href={back} className="btn primary">
            That&rsquo;s enough for now
          </Link>
        </div>
      </div>
    );
  }

  const c = order[i];
  const next = () => {
    setShown(false);
    setI(i + 1);
    if ((i + 1) % ROUND === 0 || i + 1 >= order.length) setResting(true);
  };
  const sign = (
    <div className="stack" style={{ gap: 8 }}>
      {c.url ? <SignMedia url={c.url} kind={c.kind} /> : <p>{c.how}</p>}
      {c.url && c.how && <span className="small muted">{c.how}</span>}
    </div>
  );
  const word = (
    <div className="stack" style={{ gap: 4 }}>
      <h2 style={{ fontSize: 28 }}>{c.meaning}</h2>
      {c.asl_word && <span className="small muted">ASL: {c.asl_word}</span>}
    </div>
  );

  return (
    <div className="stack">
      <nav className="chips" aria-label="Which way round">
        <button type="button" className="chip" aria-current={mode === "see" ? "page" : undefined} onClick={() => { setMode("see"); setShown(false); }}>
          See it, name it
        </button>
        <button type="button" className="chip" aria-current={mode === "make" ? "page" : undefined} onClick={() => { setMode("make"); setShown(false); }}>
          See the word, sign it
        </button>
      </nav>
      <div className="card stack">
        <span className="small muted">
          {(i % ROUND) + 1} of {Math.min(ROUND, order.length - Math.floor(i / ROUND) * ROUND)}
        </span>
        {mode === "see" ? sign : word}
        {shown ? (
          <>
            <hr style={{ border: 0, borderTop: "1px solid var(--line)", width: "100%" }} />
            {mode === "see" ? word : sign}
            <button type="button" className="btn primary" onClick={next}>
              Next
            </button>
          </>
        ) : (
          <button type="button" className="btn outline" onClick={() => setShown(true)}>
            {mode === "see" ? "What does it mean?" : "Show me the sign"}
          </button>
        )}
      </div>
      <Link href={back} className="link small" style={{ alignSelf: "center" }}>
        That&rsquo;s enough for now
      </Link>
    </div>
  );
}
