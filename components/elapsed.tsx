"use client";

import { useEffect, useState } from "react";

// A live "12:04" (or "1:02:30") counting up from a start time.
export function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);
  if (now == null) return <span>…</span>;
  const s = Math.max(0, Math.floor((now - Date.parse(since)) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return <span style={{ fontVariantNumeric: "tabular-nums" }}>{h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`}</span>;
}
