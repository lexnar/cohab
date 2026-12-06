"use client";

import { usePathname, useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { sendFeedback, type FeedbackState } from "@/app/actions";

// Pulls in the other person's changes when you come back to the app.
export function RefreshOnFocus() {
  const router = useRouter();
  useEffect(() => {
    const onVis = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [router]);
  return null;
}

// "Suggest a tweak" on every screen. Saves what you write with the page you were on.
export function TweakButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="tweak" onClick={() => setOpen(true)}>
        Suggest a tweak
      </button>
      {open && <TweakSheet onClose={() => setOpen(false)} />}
    </>
  );
}

function TweakSheet({ onClose }: { onClose: () => void }) {
  const page = usePathname();
  const [state, action, pending] = useActionState<FeedbackState, FormData>(sendFeedback, {});
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="sheet-back" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="tweak-title">
        {state.sent ? (
          <>
            <h2 id="tweak-title">Got it, thank you</h2>
            <p className="muted">It’s saved with this screen. You can see everything sent so far under Settings → Tweaks.</p>
            <button type="button" className="btn primary" onClick={onClose}>
              Close
            </button>
          </>
        ) : (
          <form action={action} className="form">
            <h2 id="tweak-title">What would make this better?</h2>
            <p className="muted small">Anything goes: something confusing, a value that feels off, an idea. A few words is plenty.</p>
            <input type="hidden" name="page" value={page} />
            <textarea name="body" className="field" autoFocus required maxLength={2000} aria-label="Your suggestion" />
            {state.error && <p className="error">{state.error}</p>}
            <div className="grid2">
              <button type="button" className="btn" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn primary" disabled={pending}>
                {pending ? "Sending…" : "Send"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn small outline"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          /* clipboard blocked: nothing to do */
        }
      }}
    >
      {done ? "Copied" : label}
    </button>
  );
}

// A submit button that shows it's working the moment it's tapped, and can't be tapped
// twice. Works inside any form that runs a server action.
export function Submit({ children, className = "btn primary", pendingText, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} aria-busy={pending} {...rest}>
      {pending && pendingText ? pendingText : children}
    </button>
  );
}

// After signing in: offer to add CoHab to the home screen, once, kindly. Android and desktop
// Chrome get a real Install button; iPhone and iPad get the two taps to do it. "Not now"
// hides it for two weeks; it never shows inside the installed app.
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
export function InstallPrompt() {
  const [show, setShow] = useState<"android" | "ios" | "menu" | null>(null);
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) return;
    let snoozed = false;
    try {
      snoozed = Number(localStorage.getItem("cohab.install.snooze") ?? 0) > Date.now();
    } catch {
      /* storage blocked: just show it */
    }
    if (snoozed) return;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as InstallEvent);
      setShow("android");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    // No install event after a few seconds (some browsers don't send one): explain the menu.
    const mobile = /android|mobile/i.test(navigator.userAgent);
    const t = ios ? setTimeout(() => setShow("ios"), 1500) : mobile ? setTimeout(() => setShow((s) => s ?? "menu"), 4000) : undefined;
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      if (t) clearTimeout(t);
    };
  }, []);
  const later = () => {
    try {
      localStorage.setItem("cohab.install.snooze", String(Date.now() + 14 * 86400000));
    } catch {
      /* fine */
    }
    setShow(null);
  };
  if (!show) return null;
  return (
    <div className="install" role="dialog" aria-label="Add CoHab to your home screen">
      <strong>Add CoHab to your home screen?</strong>
      {show === "android" ? (
        <span className="small muted">It opens like an app, full screen, with its own icon.</span>
      ) : show === "menu" ? (
        <span className="small muted">
          Open your browser&rsquo;s menu (the three dots), then tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.
        </span>
      ) : (
        <span className="small muted">
          Tap the Share button <span aria-hidden>(the square with an arrow)</span>, then <strong>Add to Home Screen</strong>. It opens like an app after that.
        </span>
      )}
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <button type="button" className="btn small" onClick={later}>
          Not now
        </button>
        {show === "android" && evt ? (
          <button
            type="button"
            className="btn small primary"
            onClick={async () => {
              await evt.prompt();
              await evt.userChoice.catch(() => null);
              setShow(null);
            }}
          >
            Install
          </button>
        ) : (
          <button type="button" className="btn small primary" onClick={later}>
            Got it
          </button>
        )}
      </div>
    </div>
  );
}
