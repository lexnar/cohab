"use client";

import { useEffect, useState } from "react";
import { appVersion, inAppNow, noteIfInApp } from "@/lib/in-app";
import { LATEST_APP } from "@/lib/app-version";

const LATER = "cohab-app-update-later";

// Remembers (per device) that CoHab is running inside its Android app, and when that app is older
// than the newest one, offers the download. "Later" hides it for a day.
export function InAppNote() {
  const [old, setOld] = useState(false);
  useEffect(() => {
    noteIfInApp();
    let later = 0;
    try {
      later = Number(localStorage.getItem(LATER)) || 0;
    } catch {}
    const show = inAppNow() && appVersion() < LATEST_APP && Date.now() - later > 24 * 3600_000;
    const t = setTimeout(() => setOld(show), 0);
    return () => clearTimeout(t);
  }, []);
  if (!old) return null;
  return (
    <div className="appupdate" role="status">
      <span>
        <b>New app version available.</b> Install it over this one; nothing gets lost.
      </span>
      <a className="btn small primary" href="/download/CoHab.apk" download>
        Download
      </a>
      <button
        type="button"
        className="btn small"
        onClick={() => {
          try {
            localStorage.setItem(LATER, String(Date.now()));
          } catch {}
          setOld(false);
        }}
      >
        Later
      </button>
    </div>
  );
}
