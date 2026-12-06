import Link from "next/link";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { redirect } from "next/navigation";
import { renameHome, saveSettings } from "../actions";
import { CopyButton, Submit } from "@/components/client";
import { Shell } from "@/components/shell";
import { loadMe } from "@/lib/home";

export const metadata = { title: "Settings · CoHab" };

const COLORS = [
  { v: "teal", c: "#1f7a72", name: "Teal" },
  { v: "purple", c: "#4b3d8f", name: "Purple" },
  { v: "rust", c: "#a5492c", name: "Rust" },
  { v: "blue", c: "#2e5c8a", name: "Blue" },
  { v: "charcoal", c: "#2b2b2b", name: "Charcoal" },
];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { saved } = await searchParams;
  const { user, me, home, members } = await loadMe();
  if (!user || !home || !me) redirect("/");
  const h = await headers();
  const joinUrl = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? "cohabapp.vercel.app"}/join/${home.join_code}`;
  const qr = await QRCode.toString(joinUrl, { type: "svg", margin: 1, color: { dark: "#16302b", light: "#ffffff" } });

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
            Color
          </legend>
          <div className="row wrap">
            {COLORS.map((c) => (
              <label key={c.v} title={c.name}>
                <input type="radio" name="color" value={c.v} defaultChecked={me.color === c.v} className="sr" />
                <span className="pen" style={{ background: c.c, display: "block" }} aria-label={c.name} />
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

      <form action="/auth/signout" method="post">
        <Submit className="link">
          Sign out
        </Submit>
      </form>
    </Shell>
  );
}
