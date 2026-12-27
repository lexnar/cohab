"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

// Per-device switch for things still being tried out. Only this browser sees them; Jenn's phone
// and the wall display stay on the regular version until they flip it too.
export function BetaToggle({ on }: { on: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(on);
  return (
    <label className="row" style={{ gap: 12, alignItems: "flex-start", cursor: "pointer" }}>
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => {
          const next = e.target.checked;
          setValue(next);
          document.cookie = next ? "cohab-beta=1; path=/; max-age=31536000; samesite=lax" : "cohab-beta=; path=/; max-age=0";
          router.refresh();
        }}
        style={{ width: 22, height: 22, marginTop: 2, flex: "none" }}
      />
      <span className="stack" style={{ gap: 2 }}>
        <span style={{ fontWeight: 600 }}>Try new things on this device</span>
        <span className="muted small">Shows features that are still being tested, like the painted house on Home. Only this device changes.</span>
      </span>
    </label>
  );
}
