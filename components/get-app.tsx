"use client";

import { useSyncExternalStore } from "react";
import { inApp } from "@/lib/in-app";

const isAndroid = () => typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

// On an Android phone that isn't using the app yet: where to get it, and why.
export function GetAndroidApp() {
  const show = useSyncExternalStore(
    () => () => {},
    () => isAndroid() && !inApp(),
    () => false,
  );
  const using = useSyncExternalStore(
    () => () => {},
    () => inApp(),
    () => false,
  );
  if (using) return <p className="muted small">You&rsquo;re using the CoHab app. Tags you write here open with one tap.</p>;
  if (!show) return null;
  return (
    <details>
      <summary className="link">Get the CoHab app for Android</summary>
      <div className="stack" style={{ gap: 6, marginTop: 10 }}>
        <span className="small">Same CoHab, as a real app: its own icon, full screen, and NFC tags open with one tap (no &ldquo;Open link?&rdquo;).</span>
        <ol className="small" style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 4 }}>
          <li>Download it below. If Chrome asks, allow it to install apps.</li>
          <li>Open the download and tap Install.</li>
          <li>If you added CoHab to your home screen before, remove that one so there&rsquo;s just the app.</li>
        </ol>
        <a className="btn small primary" href="/download/CoHab.apk" download style={{ alignSelf: "flex-start" }}>
          Download CoHab.apk
        </a>
      </div>
    </details>
  );
}
