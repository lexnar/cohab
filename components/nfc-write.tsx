"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { tagAddress } from "@/lib/in-app";

// Write a CoHab address straight onto an NFC tag, from Chrome on Android (Web NFC).
// Other browsers don't offer it, so the button simply doesn't show there; Copy still works.
type NDEFWriter = { write: (msg: { records: { recordType: string; data: string }[] }, opts?: { signal?: AbortSignal; overwrite?: boolean }) => Promise<void> };
declare global {
  interface Window {
    NDEFReader?: new () => NDEFWriter;
  }
}

const canWrite = () => typeof window !== "undefined" && "NDEFReader" in window && window.isSecureContext;

type State = "idle" | "waiting" | "done" | "error";

export function WriteTagButton({ url }: { url: string }) {
  const supported = useSyncExternalStore(
    () => () => {},
    canWrite,
    () => false,
  );
  const [state, setState] = useState<State>("idle");
  const [msg, setMsg] = useState("");
  const abort = useRef<AbortController | null>(null);

  if (!supported) return null;

  const start = async () => {
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    const timer = setTimeout(() => ctl.abort(), 30_000);
    setState("waiting");
    setMsg("Hold a tag flat against the back of your phone…");
    try {
      // write() waits for a tag, then replaces whatever was on it with this one address.
      await new window.NDEFReader!().write({ records: [{ recordType: "url", data: tagAddress(url) }] }, { signal: ctl.signal, overwrite: true });
      setState("done");
      setMsg("Written. Lock and unlock your phone, then tap the tag to try it.");
      navigator.vibrate?.(60);
    } catch (e) {
      const name = (e as Error).name;
      setState("error");
      setMsg(
        name === "AbortError"
          ? "Stopped waiting. Tap Write to a tag to try again."
          : name === "NotAllowedError"
            ? "Chrome needs permission for NFC. Allow it when asked, or turn on NFC in your phone's settings."
            : name === "NotSupportedError"
              ? "This phone or tag can't be written from here. Use Copy and NFC Tools instead."
              : "That didn't write. Hold the tag still a little longer and try again.",
      );
    } finally {
      clearTimeout(timer);
    }
  };

  return (
    <>
      {state === "waiting" ? (
        <button type="button" className="btn small outline" onClick={() => abort.current?.abort()}>
          Cancel
        </button>
      ) : (
        <button type="button" className="btn small primary" onClick={start}>
          {state === "done" ? "Write another" : "Write to a tag"}
        </button>
      )}
      {msg && (
        <span className="small" role="status" style={{ flexBasis: "100%", color: state === "error" ? "var(--muted)" : "var(--ink)" }}>
          {msg}
        </span>
      )}
    </>
  );
}
