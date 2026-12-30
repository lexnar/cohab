// Whether CoHab is running inside its Android app (the Trusted Web Activity). The app opens the
// site with ?from=app, and Chrome passes android-app://app.cohab.twa as the referrer.
const KEY = "cohab-in-app";
const SESSION = "cohab-app-session";
const VERSION = "cohab-app-version";

// True only while this page is inside the app itself (Chrome shares storage with the app, so the
// remembered flag alone can't tell a Chrome tab from the app).
export function inAppNow() {
  try {
    return sessionStorage.getItem(SESSION) === "1" || document.referrer.startsWith("android-app://app.cohab.twa");
  } catch {
    return false;
  }
}

// The installed app's version. Apps before 3 didn't say, so they count as 1.
export function appVersion() {
  try {
    return Number(localStorage.getItem(VERSION)) || 1;
  } catch {
    return 1;
  }
}

export function noteIfInApp() {
  try {
    const fromApp = new URLSearchParams(location.search).get("from") === "app" || document.referrer.startsWith("android-app://app.cohab.twa");
    if (fromApp) {
      localStorage.setItem(KEY, "1");
      sessionStorage.setItem(SESSION, "1");
      const v = Number(new URLSearchParams(location.search).get("v"));
      if (v > 0) localStorage.setItem(VERSION, String(v));
    }
  } catch {
    // Storage blocked: treat as the browser.
  }
}

export function inApp() {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

// What to write on a tag. In the app: cohab://… so Android opens it with no "Open link?" prompt.
// In a browser: the normal web address (works anywhere, with Android's prompt).
export function tagAddress(webUrl: string) {
  if (!inApp()) return webUrl;
  const u = new URL(webUrl);
  return `cohab:/${u.pathname}${u.search}`;
}

// Inside the app (0.5.0 and later), starting a load hands it to the app so it can show the live
// countdown in the notification shade. Must run straight from a tap or a form submit. Also leaves
// a short-lived note so the server skips its plainer notification for this phone.
export const HANDOFF_APP = 6;
export function handToApp(choreId: string): boolean {
  if (!inAppNow() || appVersion() < HANDOFF_APP || !/^[0-9a-f-]{36}$/i.test(choreId)) return false;
  try {
    document.cookie = `cohab-handoff=${choreId}; max-age=90; path=/; samesite=lax`;
    // A beat later, so the logging request is already on its way (a tap still counts this soon).
    setTimeout(() => {
      window.location.href = `intent://${choreId}#Intent;scheme=cohablive;package=app.cohab.twa;end`;
    }, 150);
    return true;
  } catch {
    return false;
  }
}

// Asks the app to show Android's notification prompt again, or open CoHab's notification
// settings if it was turned down before.
export function askAppForNotifications(): boolean {
  if (!inAppNow() || appVersion() < HANDOFF_APP) return false;
  window.location.href = "intent://ask#Intent;scheme=cohabnotify;package=app.cohab.twa;end";
  return true;
}
