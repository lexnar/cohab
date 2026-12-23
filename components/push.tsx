"use client";

import { inApp } from "@/lib/in-app";

import { useEffect, useState } from "react";
import { removePushSubscription, savePushSubscription, sendTestPush } from "@/app/actions";

// Registers the little service worker that shows notifications. Harmless when unused.
export function ServiceWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}

type State = "checking" | "unsupported" | "install-first" | "blocked" | "off" | "on" | "no-keys";

const b64ToBytes = (b64: string) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

function deviceName() {
  // "(app)" marks the CoHab Android app, which shows its own live countdowns.
  return baseName() + (inApp() ? " (app)" : "");
}

function baseName() {
  const ua = navigator.userAgent;
  if (/ipad/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "iPad";
  if (/iphone/i.test(ua)) return "iPhone";
  if (/android/i.test(ua)) return /mobile/i.test(ua) ? "Android phone" : "Android tablet";
  return "This computer";
}

// Turning notifications on or off for this one device.
export function PushDevice({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<State>("checking");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    (async () => {
      if (!publicKey) return setState("no-keys");
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState(ios && !standalone ? "install-first" : "unsupported");
      if (Notification.permission === "denied") return setState("blocked");
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, [publicKey]);

  const turnOn = async () => {
    setBusy(true);
    setMsg("");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setState(perm === "denied" ? "blocked" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) }));
      const r = await savePushSubscription(sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }, deviceName());
      setState(r.ok ? "on" : "off");
      if (!r.ok) setMsg("That didn't save. Try again.");
    } catch {
      setMsg("This device wouldn't turn them on. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
      setMsg("");
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    const { sent } = await sendTestPush().catch(() => ({ sent: 0 }));
    setMsg(sent ? "Sent. It should pop up in a few seconds." : "Nothing went out. Try turning it off and on again.");
    setBusy(false);
  };

  if (state === "checking") return <p className="muted small">Checking this device…</p>;
  if (state === "no-keys") return <p className="muted small">Notifications aren&rsquo;t switched on for the app yet (the push keys still need adding in Vercel).</p>;
  if (state === "install-first")
    return (
      <p className="small">
        On iPhone and iPad, notifications only work from the home-screen app. Tap Share, then <strong>Add to Home Screen</strong>, open CoHab from there, and come back to this page.
      </p>
    );
  if (state === "unsupported") return <p className="muted small">This browser can&rsquo;t show notifications. Try Chrome, or the home-screen app.</p>;
  if (state === "blocked")
    return <p className="small">Notifications are blocked for CoHab on this device. You can allow them in the browser&rsquo;s site settings (or the phone&rsquo;s app settings), then come back here.</p>;

  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="toggle">
        <span>
          On this device
          <span className="muted small" style={{ display: "block" }}>
            {state === "on" ? "On. Each phone or tablet is turned on separately." : "Off. Turning it on asks the device for permission."}
          </span>
        </span>
        {state === "on" ? (
          <button type="button" className="btn small" onClick={turnOff} disabled={busy}>
            Turn off
          </button>
        ) : (
          <button type="button" className="btn small primary" onClick={turnOn} disabled={busy}>
            {busy ? "Asking…" : "Turn on"}
          </button>
        )}
      </div>
      {state === "on" && (
        <button type="button" className="link" style={{ alignSelf: "flex-start" }} onClick={test} disabled={busy}>
          Send me a test
        </button>
      )}
      {msg && <p className="small" role="status">{msg}</p>}
    </div>
  );
}
