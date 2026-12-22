// Whether CoHab is running inside its Android app (the Trusted Web Activity). The app opens the
// site with ?from=app, and Chrome passes android-app://app.cohab.twa as the referrer.
const KEY = "cohab-in-app";

export function noteIfInApp() {
  try {
    const fromApp = new URLSearchParams(location.search).get("from") === "app" || document.referrer.startsWith("android-app://app.cohab.twa");
    if (fromApp) localStorage.setItem(KEY, "1");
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
