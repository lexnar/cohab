"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

// "41:12" counting down to a time; when it hits zero the page refreshes to show it's done.
export function Countdown({ ends }: { ends: string }) {
  const [now, setNow] = useState<number | null>(null);
  const router = useRouter();
  const fired = useRef(false);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);
  const left = now == null ? null : Math.max(0, Math.round((Date.parse(ends) - now) / 1000));
  useEffect(() => {
    if (left === 0 && !fired.current) {
      fired.current = true;
      navigator.vibrate?.([120, 80, 120]);
      router.refresh();
    }
  }, [left, router]);
  if (left == null) return <span>…</span>;
  const h = Math.floor(left / 3600);
  const m = Math.floor((left % 3600) / 60);
  const s = String(left % 60).padStart(2, "0");
  return <span style={{ fontVariantNumeric: "tabular-nums" }}>{h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`}</span>;
}
