"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore } from "react";
import { registerBlankTag } from "@/app/tag-actions";
import { inApp, tagAddress } from "@/lib/in-app";

type NDEFWriter = { write: (msg: { records: { recordType: string; data: string }[] }, opts?: { signal?: AbortSignal; overwrite?: boolean }) => Promise<void> };
const canWrite = () => typeof window !== "undefined" && "NDEFReader" in window && window.isSecureContext;
const write = (url: string, signal: AbortSignal) => new (window as unknown as { NDEFReader: new () => NDEFWriter }).NDEFReader().write({ records: [{ recordType: "url", data: url }] }, { signal, overwrite: true });

const why = (e: unknown) => {
  const n = (e as Error).name;
  return n === "AbortError"
    ? "Stopped."
    : n === "NotAllowedError"
      ? "Chrome needs permission for NFC. Allow it when asked, or turn NFC on in your phone's settings."
      : "That didn't write. Hold the sticker still a little longer and try again.";
};

// Set up a tag: hold the phone to an empty sticker, CoHab writes it, then asks what happens there.
// Write blank tags: write a stack of stickers in a row; each one asks the first time it's tapped.
export function TagWriter() {
  const supported = useSyncExternalStore(() => () => {}, canWrite, () => false);
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "one" | "batch">("idle");
  const [msg, setMsg] = useState("");
  const [count, setCount] = useState(0);
  const stop = useRef<AbortController | null>(null);

  if (!supported) {
    return (
      <p className="muted small">
        Writing tags works in Chrome on Android. Open CoHab there (or the CoHab app installed from Chrome) to set up tags.
      </p>
    );
  }

  const one = async () => {
    const id = crypto.randomUUID();
    const ctl = new AbortController();
    stop.current = ctl;
    setMode("one");
    setMsg("Hold your phone to the sticker…");
    try {
      await write(tagAddress(`${location.origin}/tag/${id}`), ctl.signal);
      navigator.vibrate?.(60);
      const r = await registerBlankTag(id);
      if ("error" in r) {
        setMode("idle");
        return setMsg(r.error);
      }
      router.push(`/tag/${id}/setup`);
    } catch (e) {
      setMode("idle");
      setMsg(why(e));
    }
  };

  const batch = async () => {
    const ctl = new AbortController();
    stop.current = ctl;
    setMode("batch");
    let n = 0;
    setCount(0);
    let failed = false;
    while (!ctl.signal.aborted) {
      const id = crypto.randomUUID();
      setMsg(n ? `${n} written. Hold the next sticker…` : "Hold the first sticker to your phone…");
      try {
        await write(tagAddress(`${location.origin}/tag/${id}`), ctl.signal);
        const r = await registerBlankTag(id);
        if ("error" in r) {
          setMsg(r.error);
          failed = true;
          break;
        }
        n++;
        setCount(n);
        navigator.vibrate?.(60);
        // A moment to move the phone off the sticker before the next one.
        await new Promise<void>((r) => {
          const t = setTimeout(r, 1200);
          ctl.signal.addEventListener("abort", () => (clearTimeout(t), r()), { once: true });
        });
      } catch (e) {
        if (!ctl.signal.aborted) {
          setMsg(why(e));
          failed = true;
        }
        break;
      }
    }
    if (!failed) setMsg(`${n} blank tag${n === 1 ? "" : "s"} written. Each one asks what it's for the first time it's tapped.`);
    setMode("idle");
    router.refresh();
  };

  return (
    <div className="stack" style={{ gap: 8 }}>
      {mode === "idle" ? (
        <div className="row wrap" style={{ gap: 8 }}>
          <button type="button" className="btn primary" onClick={one}>
            Set up a tag
          </button>
          <button type="button" className="btn" onClick={batch}>
            Write blank tags
          </button>
        </div>
      ) : (
        <div className="row wrap" style={{ gap: 8 }}>
          <button type="button" className="btn" onClick={() => stop.current?.abort()}>
            {mode === "batch" ? `Done (${count} written)` : "Cancel"}
          </button>
        </div>
      )}
      {msg && (
        <span className="small" role="status">
          {msg}
        </span>
      )}
      <span className="muted small">{inApp() ? "Written for the CoHab app: a tap opens it straight away." : "Tip: write tags from the CoHab app and a tap opens with no \u201cOpen link?\u201d step."}</span>
    </div>
  );
}
