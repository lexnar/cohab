"use client";

import { useEffect, useState } from "react";
import { HANDOFF_APP, appVersion, askAppForNotifications, inAppNow } from "@/lib/in-app";

// Only inside the Android app: the live washer and dryer countdowns are the app's own
// notifications, with their own switch in Android. This checks it (asks, or opens the switch).
export function AppNotify() {
  const [where, setWhere] = useState<"browser" | "old" | "app">("browser");
  useEffect(() => {
    const t = setTimeout(() => setWhere(!inAppNow() ? "browser" : appVersion() < HANDOFF_APP ? "old" : "app"), 0);
    return () => clearTimeout(t);
  }, []);
  if (where === "browser") return null;
  return (
    <div className="stack" style={{ gap: 6 }}>
      <strong>Live countdowns on this phone</strong>
      {where === "old" ? (
        <p className="muted small" style={{ margin: 0 }}>Update the CoHab app to show the washer and dryer counting down in your notifications.</p>
      ) : (
        <>
          <p className="muted small" style={{ margin: 0 }}>
            The washer and dryer count down in your notifications while they run. Android keeps a separate switch for that; if nothing shows up, check it here.
          </p>
          <button type="button" className="btn small outline" style={{ alignSelf: "flex-start" }} onClick={() => askAppForNotifications()}>
            Check the app&rsquo;s notification switch
          </button>
        </>
      )}
    </div>
  );
}
