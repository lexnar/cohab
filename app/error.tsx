"use client";

import Link from "next/link";
import { useEffect } from "react";

// If something breaks, say so kindly and offer a way forward, never a blank screen.
export default function ErrorScreen({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="main">
      <h1>That didn&rsquo;t work</h1>
      <p className="muted">Nothing you did wrong. Try again, and if it keeps happening, tap &ldquo;Suggest a tweak&rdquo; or tell Claude what you were doing.</p>
      {error.digest && <p className="muted small">Code for Claude: {error.digest}</p>}
      <button type="button" className="btn primary" onClick={reset}>
        Try again
      </button>
      <Link href="/" className="btn">
        Go home
      </Link>
    </main>
  );
}
