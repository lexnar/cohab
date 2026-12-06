"use client";

import { useActionState, useState } from "react";
import { sendSignInLink, signInWithGoogle, verifySignInCode, type SignInState } from "@/app/auth-actions";

// Email link (with a typed code as backup), plus Google once it's turned on in Supabase.
export function SignInForm({ google = false, next = "/" }: { google?: boolean; next?: string }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(sendSignInLink, {});
  if (state.sent) return <CodeForm email={state.sent} next={next} />;
  return (
    <div className="card stack">
      {google && <GoogleButton next={next} />}
      <form action={action} className="form">
        <input type="hidden" name="next" value={next} />
        <label className="label" htmlFor="email">
          Your email
        </label>
        <input id="email" name="email" type="email" autoComplete="email" required className="field" />
        <button type="submit" className="btn primary" disabled={pending}>
          {pending ? "Sending…" : "Email me a sign-in link"}
        </button>
        {state.error && <p className="error">{state.error}</p>}
      </form>
    </div>
  );
}

function GoogleButton({ next }: { next: string }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(signInWithGoogle, {});
  return (
    <form action={action} className="stack">
      <input type="hidden" name="next" value={next} />
      <button type="submit" className="btn" disabled={pending}>
        {pending ? "Opening Google…" : "Continue with Google"}
      </button>
      {state.error && <p className="error">{state.error}</p>}
    </form>
  );
}

function CodeForm({ email, next }: { email: string; next: string }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(verifySignInCode, { sent: email });
  const [typing, setTyping] = useState(false);
  return (
    <div className="card stack">
      <h2>Check your email</h2>
      <p className="muted">We sent a link to {email}. Tap it and you’re in.</p>
      {typing ? (
        <form action={action} className="form">
          <input type="hidden" name="email" value={email} />
          <input type="hidden" name="next" value={next} />
          <label className="label" htmlFor="code">
            Code from the email
          </label>
          <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" className="field" required />
          <button type="submit" className="btn primary" disabled={pending}>
            {pending ? "Checking…" : "Sign in"}
          </button>
          {state.error && <p className="error">{state.error}</p>}
        </form>
      ) : (
        <button type="button" className="link" onClick={() => setTyping(true)} style={{ alignSelf: "flex-start" }}>
          The link opened somewhere else? Type the code instead
        </button>
      )}
    </div>
  );
}
