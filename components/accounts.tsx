"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";

// Shared display (a wall tablet or frame): this device keeps both people's sign-ins so
// switching is one tap. Off unless turned on for this device in Settings; phones never keep
// anyone else's sign-in. The saved sign-ins stay in this browser only.

const KEY = "cohab-accounts";
const FLAG = "cohab-shared-display";
type Saved = { id: string; name: string; color: string; access_token: string; refresh_token: string };
type Person = { id: string; display_name: string; color: string };

const read = (): Record<string, Saved> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
};
const write = (v: Record<string, Saved>) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {}
  window.dispatchEvent(new Event("cohab-accounts"));
};
// Read this device's saved state as a store, so the switcher updates when it changes.
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener("cohab-accounts", cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener("cohab-accounts", cb);
  };
};
const snap = () => {
  try {
    return `${localStorage.getItem(FLAG) ?? ""}|${localStorage.getItem(KEY) ?? ""}`;
  } catch {
    return "|";
  }
};
function useDevice() {
  const raw = useSyncExternalStore(subscribe, snap, () => "|");
  const on = raw.startsWith("1|");
  let saved: Record<string, Saved> = {};
  try {
    saved = JSON.parse(raw.slice(raw.indexOf("|") + 1) || "{}");
  } catch {}
  return { on, saved };
}
export const isShared = () => {
  try {
    return localStorage.getItem(FLAG) === "1";
  } catch {
    return false;
  }
};

// Drop this browser's sign-in cookies without telling the server, so the session stays alive
// for switching back.
function forgetHere() {
  for (const c of document.cookie.split(";")) {
    const name = c.split("=")[0].trim();
    if (/^sb-.+-auth-token(\.\d+)?$/.test(name)) document.cookie = `${name}=; Max-Age=0; path=/`;
  }
}

// Keep the current person's sign-in up to date in the saved list (tokens renew over time).
async function saveCurrent(me: Person) {
  const sb = createClient();
  const { data } = await sb.auth.getSession();
  const s = data.session;
  if (!s || s.user.id !== me.id) return;
  write({ ...read(), [me.id]: { id: me.id, name: me.display_name, color: me.color, access_token: s.access_token, refresh_token: s.refresh_token } });
}

export function SharedDisplaySync({ me }: { me: Person }) {
  useEffect(() => {
    if (!isShared()) return;
    saveCurrent(me);
    const sb = createClient();
    const { data } = sb.auth.onAuthStateChange((_e, s) => {
      if (s && s.user.id === me.id && isShared()) saveCurrent(me);
    });
    return () => data.subscription.unsubscribe();
  }, [me]);

  // On a wall display, the first touch hides the browser's toolbar (browsers only allow
  // full screen from a tap). It stays across pages; after a reload the next tap does it again.
  useEffect(() => {
    if (!isShared()) return;
    const go = () => {
      const el = document.documentElement;
      if (!document.fullscreenElement && el.requestFullscreen) {
        el.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
      }
    };
    document.addEventListener("pointerup", go, true);
    return () => document.removeEventListener("pointerup", go, true);
  }, []);
  return null;
}

// Tap a face to switch. Someone not saved yet signs in once with Google, then they're saved too.
export function AccountSwitcher({ me, members, colorOf }: { me: Person; members: Person[]; colorOf: Record<string, string> }) {
  const { on, saved } = useDevice();
  const [busy, setBusy] = useState<string | null>(null);
  if (!on || members.length < 2) return null;

  const switchTo = async (p: Person) => {
    if (p.id === me.id) return;
    setBusy(p.id);
    await saveCurrent(me);
    const s = read()[p.id];
    const sb = createClient();
    if (s) {
      const { error } = await sb.auth.setSession({ access_token: s.access_token, refresh_token: s.refresh_token });
      if (!error) {
        window.location.assign("/");
        return;
      }
      console.warn("CoHab: couldn't switch with the saved sign-in:", error.message);
      const all = read();
      delete all[p.id];
      write(all);
    }
    // Not saved yet (or their sign-in expired): sign in fresh. Only forget the sign-in in this
    // browser; signing out would end the saved session for good.
    forgetHere();
    window.location.assign(`/?who=${encodeURIComponent(p.display_name || "")}`);
  };

  return (
    <div className="switcher" role="group" aria-label="Who's using CoHab">
      {members.map((p) => {
        const current = p.id === me.id;
        const known = current || Boolean(saved[p.id]);
        return (
          <button
            key={p.id}
            type="button"
            className="face"
            aria-pressed={current}
            aria-label={current ? `${p.display_name || "You"} (using now)` : `Switch to ${p.display_name || "them"}${known ? "" : " (signs in once)"}`}
            onClick={() => switchTo(p)}
            disabled={busy !== null}
            style={{ background: colorOf[p.id], opacity: busy && busy !== p.id ? 0.5 : 1 }}
          >
            {busy === p.id ? "…" : (p.display_name || "?").slice(0, 1).toUpperCase()}
            <span>{p.display_name || "Someone"}</span>
          </button>
        );
      })}
    </div>
  );
}

// The Settings switch for this one device.
export function SharedDisplaySetting({ me, members }: { me: Person; members: Person[] }) {
  const { on, saved } = useDevice();
  const toggle = async () => {
    const next = !on;
    try {
      if (next) localStorage.setItem(FLAG, "1");
      else {
        localStorage.removeItem(FLAG);
        localStorage.removeItem(KEY);
      }
    } catch {}
    if (next) await saveCurrent(me);
    window.location.reload();
  };
  const others = members.filter((p) => p.id !== me.id);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="toggle">
        <span>
          This is a shared display
          <span className="muted small" style={{ display: "block" }}>
            For a wall tablet or frame: keeps everyone signed in here and adds a one-tap switcher. Anyone at this screen can switch to either of you, including your notes. Leave it off on your phone.
          </span>
        </span>
        <button type="button" className={`btn small${on ? "" : " primary"}`} onClick={toggle}>
          {on ? "Turn off" : "Turn on"}
        </button>
      </div>
      {on && others.length > 0 && (
        <p className="small muted">
          {others.map((p) => `${p.display_name || "They"} ${saved[p.id] ? "is saved here" : "signs in once from the switcher"}`).join(" · ")}
        </p>
      )}
    </div>
  );
}
