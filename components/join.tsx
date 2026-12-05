"use client";

import { useActionState } from "react";
import { joinHome, type JoinState } from "@/app/actions";

export function JoinForm() {
  const [state, action, pending] = useActionState<JoinState, FormData>(joinHome, {});
  return (
    <form action={action} className="form">
      <label className="label" htmlFor="j-name">
        What should we call you?
      </label>
      <input id="j-name" name="display_name" className="field" maxLength={40} autoComplete="given-name" />
      <label className="label" htmlFor="j-code">
        Home code
      </label>
      <input id="j-code" name="code" className="field" required maxLength={12} autoCapitalize="characters" placeholder="6 letters and numbers" />
      <button type="submit" className="btn primary" disabled={pending}>
        {pending ? "Joining…" : "Join"}
      </button>
      {state.error && <p className="error">{state.error}</p>}
    </form>
  );
}
