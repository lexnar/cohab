import { GetAndroidApp } from "@/components/get-app";
import { ApproveDisplay } from "@/components/pair";
import Link from "next/link";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { redirect } from "next/navigation";
import { renameHome, saveNotifyPrefs, saveSettings } from "../actions";
import { CopyButton, Submit } from "@/components/client";
import { SharedDisplaySetting } from "@/components/accounts";
import { PushDevice } from "@/components/push";
import { AppNotify } from "@/components/app-notify";
import { MODES, THEMES, themeOf } from "@/lib/themes";
import { Shell } from "@/components/shell";
import { vapidPublicKey } from "@/lib/push";
import { createClient } from "@/lib/supabase/server";
import { loadMe } from "@/lib/home";
import { cookies } from "next/headers";
import { BetaToggle } from "@/components/beta-toggle";
import { VERSION } from "@/lib/version";

export const metadata = { title: "Settings · CoHab" };


export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { saved } = await searchParams;
  const { user, me, home, members } = await loadMe();
  if (!user || !home || !me) redirect("/");
  const h = await headers();
  const joinUrl = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? "cohabapp.vercel.app"}/join/${home.join_code}`;
  const supabase = await createClient();
  const { data: prefs } = await supabase.from("notify_prefs").select("must_dos, notes, bills, catch_up, catch_up_hour, am_hour, pm_hour, quiet_start, quiet_end").eq("user_id", user.id).maybeSingle();
  const p = prefs ?? { must_dos: true, notes: true, bills: true, catch_up: true, catch_up_hour: 21, am_hour: 9, pm_hour: 19, quiet_start: 22, quiet_end: 8 };
  const qr = await QRCode.toString(joinUrl, { type: "svg", margin: 1, color: { dark: "#111111", light: "#ffffff" } });

  return (
    <Shell active={null}>
      <h1>Make it yours</h1>
      <p className="muted">These only change your own screens.</p>
      {saved && <p className="banner ok">Saved.</p>}

      <form action={saveSettings} className="card form">
        <label className="label" htmlFor="s-name">
          Your name
        </label>
        <input id="s-name" name="display_name" className="field" maxLength={40} defaultValue={me.display_name} />
        <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label" style={{ marginBottom: 8 }}>
            Theme
          </legend>
          <div className="themes">
            {THEMES.map((t) => (
              <label key={t.v} className="themepick">
                <input type="radio" name="color" value={t.v} defaultChecked={themeOf(me.color).v === t.v} className="sr" />
                <span className="swatch" aria-hidden>
                  {([t.light, t.dark] as const).map((c, i) => (
                    <span key={i} style={{ background: c.bg }}>
                      <span className="mini" style={{ background: c.surface }}>
                        <i style={{ background: c.ink }} />
                        <b style={{ background: c.accent }} />
                      </span>
                    </span>
                  ))}
                </span>
                <span className="tname">{t.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label" style={{ marginBottom: 8 }}>
            Light or dark
          </legend>
          <div className="chips">
            {MODES.map((m) => (
              <label key={m.v}>
                <input type="radio" name="mode" value={m.v} defaultChecked={(me.mode ?? "auto") === m.v} className="sr" />
                <span className="chip">{m.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="toggle">
          <span>
            One thing at a time
            <span className="muted small" style={{ display: "block" }}>
              Show only the single next thing, with the rest folded away
            </span>
          </span>
          <input type="checkbox" name="one_at_a_time" defaultChecked={me.one_at_a_time} />
        </label>
        <label className="toggle">
          <span>Bigger text</span>
          <input type="checkbox" name="big_text" defaultChecked={me.big_text} />
        </label>
        <label className="toggle">
          <span>
            Show heat on the house map
            <span className="muted small" style={{ display: "block" }}>
              Turn off if it feels like pressure
            </span>
          </span>
          <input type="checkbox" name="show_heat" defaultChecked={me.show_heat} />
        </label>
        <label className="toggle">
          <span>Show the streak</span>
          <input type="checkbox" name="show_streak" defaultChecked={me.show_streak} />
        </label>
        <Submit pendingText="Saving…">Save</Submit>
      </form>

      <section id="notify" className="card stack">
        <h2>Notifications</h2>
        <p className="muted small">One gentle nudge at a time, never a pile. Off until you turn it on here.</p>
        <PushDevice publicKey={vapidPublicKey} />
        <AppNotify />
        <form action={saveNotifyPrefs} className="form">
          <label className="toggle">
            <span>
              Must-dos still open
              <span className="muted small" style={{ display: "block" }}>
                Meds and meals: once in the morning, once in the evening, only if something&rsquo;s left
              </span>
            </span>
            <input type="checkbox" name="must_dos" defaultChecked={p.must_dos} />
          </label>
          <div className="row wrap" style={{ gap: 12 }}>
            <HourSelect name="am_hour" label="Morning nudge" value={p.am_hour} from={5} to={11} />
            <HourSelect name="pm_hour" label="Evening nudge" value={p.pm_hour} from={13} to={23} />
          </div>
          <label className="toggle">
            <span>
              End of the day, if nothing was logged
              <span className="muted small" style={{ display: "block" }}>
                In case things got done and nobody tapped them. Skipped if either of you logged anything.
              </span>
            </span>
            <input type="checkbox" name="catch_up" defaultChecked={p.catch_up} />
          </label>
          <div className="row wrap" style={{ gap: 12 }}>
            <HourSelect name="catch_up_hour" label="Ask at" value={p.catch_up_hour} from={17} to={23} />
          </div>
          <label className="toggle">
            <span>
              Notes for me
              <span className="muted small" style={{ display: "block" }}>
                Just that one arrived, never what it says
              </span>
            </span>
            <input type="checkbox" name="notes" defaultChecked={p.notes} />
          </label>
          <label className="toggle">
            <span>
              Bills coming up
              <span className="muted small" style={{ display: "block" }}>
                A heads-up before bills that aren&rsquo;t on autopay
              </span>
            </span>
            <input type="checkbox" name="bills" defaultChecked={p.bills} />
          </label>
          <div className="row wrap" style={{ gap: 12 }}>
            <HourSelect name="quiet_start" label="Quiet from" value={p.quiet_start} from={0} to={23} />
            <HourSelect name="quiet_end" label="until" value={p.quiet_end} from={0} to={23} />
          </div>
          <Submit pendingText="Saving…">Save notifications</Submit>
        </form>
      </section>

      <section className="card stack">
        <h2>{home.name}</h2>
        <p className="muted">
          {members.map((m) => (m.id === user.id ? "You" : m.display_name || "Someone")).join(", ")}
        </p>
        <div className="stack" style={{ alignItems: "center", gap: 8 }}>
          <span className="sec">Scan to join</span>
          <div className="qr" role="img" aria-label="QR code to join this home" dangerouslySetInnerHTML={{ __html: qr }} />
          <span className="small muted center">Point the other phone&rsquo;s camera at this. They sign in and tap Join.</span>
        </div>
        <div className="row between wrap">
          <span>
            Or the code: <strong style={{ letterSpacing: "0.12em" }}>{home.join_code}</strong>
          </span>
          <span className="row">
            <CopyButton text={joinUrl} label="Copy link" />
            <CopyButton text={home.join_code} label="Copy code" />
          </span>
        </div>
        <details>
          <summary className="link">Rename the home</summary>
          <form action={renameHome} className="row" style={{ marginTop: 8 }}>
            <input name="name" className="field" maxLength={60} defaultValue={home.name} aria-label="Home name" />
            <Submit className="btn">Save</Submit>
          </form>
        </details>
      </section>

      <Link href="/feedback" className="card line" style={{ textDecoration: "none", color: "inherit" }}>
        <h2>Tweaks</h2>
        <p className="muted small">Everything you&apos;ve both suggested with the &ldquo;Suggest a tweak&rdquo; button</p>
      </Link>

      <section className="card stack">
        <h2>This device</h2>
        <BetaToggle on={(await cookies()).get("cohab-beta")?.value === "1"} />
        <GetAndroidApp />
        <details>
          <summary className="link">Sign in a display</summary>
          <div style={{ marginTop: 10 }}>
            <ApproveDisplay />
          </div>
        </details>
        <SharedDisplaySetting me={{ id: me.id, display_name: me.display_name, color: me.color }} members={members.map((m) => ({ id: m.id, display_name: m.display_name, color: m.color }))} />
      </section>

      <p className="muted small" style={{ textAlign: "center" }}>
        CoHab {VERSION.app} · build {VERSION.commit}
        {VERSION.test ? " · test build" : ""}
      </p>

      <form action="/auth/signout" method="post">
        <Submit className="link">
          Sign out
        </Submit>
      </form>
    </Shell>
  );
}

const hourLabel = (h: number) => (h === 0 ? "Midnight" : h === 12 ? "Noon" : h < 12 ? `${h} AM` : `${h - 12} PM`);

function HourSelect({ name, label, value, from, to }: { name: string; label: string; value: number; from: number; to: number }) {
  return (
    <label className="stack" style={{ gap: 4, flex: "1 1 140px" }}>
      <span className="label">{label}</span>
      <select name={name} className="field" defaultValue={value}>
        {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((h) => (
          <option key={h} value={h}>
            {hourLabel(h)}
          </option>
        ))}
      </select>
    </label>
  );
}
