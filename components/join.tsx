"use client";

import { useActionState } from "react";
import { joinHome, type JoinState } from "@/app/actions";

export function JoinForm({ code }: { code?: string }) {
  const [state, action, pending] = useActionState<JoinState, FormData>(joinHome, {});
  return (
    <form action={action} className="form">
      {code ? (
        <input type="hidden" name="code" value={code} />
      ) : (
        <>
          <label className="label" htmlFor="j-code">
            Home code
          </label>
          <input id="j-code" name="code" className="field" required maxLength={12} autoCapitalize="characters" placeholder="6 letters and numbers" />
        </>
      )}
      <button type="submit" className="btn primary" disabled={pending}>
        {pending ? "Joining…" : code ? "Join this home" : "Join"}
      </button>
      {state.error && <p className="error">{state.error}</p>}
    </form>
  );
}
