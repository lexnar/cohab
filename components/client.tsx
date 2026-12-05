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
