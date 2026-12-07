"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { finishBankLink, startBankLink, syncBanks } from "@/app/bank-actions";

type PlaidHandler = { open: () => void; destroy: () => void };
type PlaidGlobal = { create: (o: { token: string; onSuccess: (publicToken: string, meta: { institution?: { name?: string } | null }) => void; onExit: (err: unknown) => void }) => PlaidHandler };
declare global {
  interface Window {
    Plaid?: PlaidGlobal;
  }
}

function loadPlaid(): Promise<PlaidGlobal> {
  if (window.Plaid) return Promise.resolve(window.Plaid);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://cdn.plaid.com/link/v2/stable/link-initialize.js";
    s.onload = () => (window.Plaid ? resolve(window.Plaid) : reject(new Error("no plaid")));
    s.onerror = () => reject(new Error("blocked"));
    document.head.appendChild(s);
  });
}

// Opens Plaid's own sign-in window. CoHab never sees the bank password.
export function ConnectBank({ label = "Connect Crew" }: { label?: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "opening" | "saving" | "done">("idle");
  const [msg, setMsg] = useState("");
  const go = async () => {
    setState("opening");
    setMsg("");
    try {
      const [P, t] = await Promise.all([loadPlaid(), startBankLink()]);
      if (!t.token) {
        setMsg(t.error ?? "Couldn't start the connection.");
        return setState("idle");
      }
      const h = P.create({
        token: t.token,
        onSuccess: async (publicToken, meta) => {
          setState("saving");
          const r = await finishBankLink(publicToken, meta.institution?.name ?? "Bank");
          if (r.error) {
            setMsg(r.error);
            setState("idle");
          } else {
            setState("done");
            setMsg("Connected. Recurring charges will show up here; the first look can take a few minutes.");
            router.refresh();
          }
          h.destroy();
        },
        onExit: () => {
          setState((s) => (s === "opening" ? "idle" : s));
        },
      });
      h.open();
    } catch {
      setMsg("Plaid's window didn't load. Check the connection and try again.");
      setState("idle");
    }
  };
  return (
    <div className="stack" style={{ gap: 8 }}>
      <button type="button" className="btn primary" onClick={go} disabled={state === "opening" || state === "saving"} style={{ alignSelf: "flex-start" }}>
        {state === "opening" ? "Opening…" : state === "saving" ? "Connecting…" : label}
      </button>
      {msg && (
        <p className="small" role="status">
          {msg}
        </p>
      )}
    </div>
  );
}

// Checks the bank quietly when the page opens (at most every few hours), or right now.
export function BankSync({ auto = true }: { auto?: boolean }) {
  const router = useRouter();
  const ran = useRef(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    if (!auto || ran.current) return;
    ran.current = true;
    syncBanks(false)
      .then((r) => {
        if (r.changed) router.refresh();
        if (r.waiting) setMsg("Still getting your history from the bank. More will show up soon.");
      })
      .catch(() => {});
  }, [auto, router]);
  const now = async () => {
    setBusy(true);
    setMsg("");
    const r = await syncBanks(true).catch(() => ({ changed: false, error: "That didn't go through. Try again." }) as Awaited<ReturnType<typeof syncBanks>>);
    setMsg(r.error ?? (r.waiting ? "Still getting your history from the bank. More will show up soon." : "Up to date."));
    setBusy(false);
    router.refresh();
  };
  return (
    <span className="row wrap" style={{ gap: 10 }}>
      <button type="button" className="link small" onClick={now} disabled={busy}>
        {busy ? "Checking…" : "Check now"}
      </button>
      {msg && (
        <span className="small muted" role="status">
          {msg}
        </span>
      )}
    </span>
  );
}

// Quietly keeps the bank current whenever either of you opens CoHab: asks at most every
// 30 minutes from this device; the server only goes to the bank once an hour.
export function BankAutoSync() {
  const router = useRouter();
  useEffect(() => {
    const k = "cohab-bank-sync";
    let last = 0;
    try {
      last = Number(localStorage.getItem(k)) || 0;
    } catch {}
    if (Date.now() - last < 30 * 60 * 1000) return;
    try {
      localStorage.setItem(k, String(Date.now()));
    } catch {}
    syncBanks(false)
      .then((r) => r.changed && router.refresh())
      .catch(() => {});
  }, [router]);
  return null;
}
