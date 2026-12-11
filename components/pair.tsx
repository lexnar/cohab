"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { approveDisplayPair, checkDisplayPair, startDisplayPair, type ApproveState } from "@/app/pair-actions";
import { createClient } from "@/lib/supabase/client";

// On the display's sign-in screen: show a code, wait for a phone to approve it, then sign in.
export function DisplayPair() {
  const [open, setOpen] = useState(false);
  const [pair, setPair] = useState<{ code: string; id: string; secret: string } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const live = useRef(true);
  const box = useRef<HTMLElement>(null);

  const newCode = async () => {
    setBusy(true);
    setMsg(null);
    const r = await startDisplayPair();
    setBusy(false);
    if (r.ok) setPair({ code: r.code, id: r.id, secret: r.secret });
    else setMsg(r.error);
  };

  useEffect(() => {
    live.current = true;
    if (!pair) return;
    box.current?.scrollIntoView({ block: "nearest" });
    const t = setInterval(async () => {
      const r = await checkDisplayPair(pair.id, pair.secret);
      if (!live.current) return;
      if (r.state === "expired") {
        clearInterval(t);
        setPair(null);
        setMsg("That code ran out. Get a new one when you're ready.");
      } else if (r.state === "ready") {
        clearInterval(t);
        setMsg("Signing in…");
        const { error } = await createClient().auth.verifyOtp({ token_hash: r.token_hash, type: "magiclink" });
        if (error) {
          setPair(null);
          setMsg("The phone approved it, but signing in didn't finish. Get a new code and try again.");
        } else {
          window.location.assign("/");
        }
      }
    }, 2000);
    return () => {
      live.current = false;
      clearInterval(t);
    };
  }, [pair]);

  if (!open) {
    return (
      <button
        type="button"
        className="btn block"
        onClick={() => {
          setOpen(true);
          newCode();
        }}
      >
        Sign in from your phone instead
      </button>
    );
  }

  return (
    <section ref={box} className="card stack pair" style={{ textAlign: "center" }}>
      <h2>Sign in from your phone</h2>
      {pair ? (
        <>
          <p className="muted">On your phone, open CoHab → Settings → <strong>Sign in a display</strong>, and type:</p>
          <p className="pair-code" aria-label={`Code ${pair.code.split("").join(" ")}`}>
            {pair.code.slice(0, 3)} {pair.code.slice(3)}
          </p>
          <p className="muted small">This screen signs in as whoever types it. The code works for 10 minutes.</p>
        </>
      ) : (
        !msg && <p className="muted">Getting a code…</p>
      )}
      {msg && <p className="muted">{msg}</p>}
      {!pair && !busy && (
        <button type="button" className="btn" onClick={newCode}>
          Get a new code
        </button>
      )}
    </section>
  );
}

// On your phone, in Settings: type the code a display is showing.
export function ApproveDisplay() {
  const [state, action, pending] = useActionState<ApproveState, FormData>(approveDisplayPair, null);
  return (
    <form action={action} className="stack" style={{ gap: 8 }}>
      <p className="muted small">
        On the display, tap <strong>Sign in from your phone instead</strong>, then type the code it shows. The display signs in as you.
      </p>
      <div className="row" style={{ gap: 8 }}>
        <input
          name="code"
          className="field"
          placeholder="ABC 123"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={9}
          style={{ flex: 1, letterSpacing: "0.15em", textTransform: "uppercase" }}
          aria-label="Code on the display"
        />
        <button className="btn primary" disabled={pending}>
          {pending ? "Signing in…" : "Sign it in"}
        </button>
      </div>
      {state?.ok && <p className="banner ok">Done. The display will switch to you in a moment.</p>}
      {state?.error && <p className="muted">{state.error}</p>}
    </form>
  );
}
