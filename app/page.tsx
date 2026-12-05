import Link from "next/link";
import { createHome } from "./actions";
import { ChoreCard, FewThenFold, MustDoList, MustDosCovered } from "@/components/chores";
import { Submit } from "@/components/client";
import { MailIcon } from "@/components/icons";
import { JoinForm } from "@/components/join";
import { Shell } from "@/components/shell";
import { SignInForm } from "@/components/sign-in";
import { aboutChores, loadHouse, loadMe, loadNotesFor, nameOf } from "@/lib/home";
import { supabaseConfigured } from "@/lib/supabase/env";
import { googleSignInEnabled } from "@/lib/supabase/providers";
import { STARTER_CHORES, TEMPLATES } from "@/lib/template";
import { greeting } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  if (!supabaseConfigured) return <NotSetUp />;
  const { user, me, home, members } = await loadMe();
  if (!user) return <Welcome google={await googleSignInEnabled()} />;
  if (!home) return <Onboarding />;

  const [house, notes] = await Promise.all([loadHouse(home.id, user.id, members.length), loadNotesFor(home.id, user.id)]);
  const show = me?.one_at_a_time ? 1 : 3;
  const anyObligations = house.chores.some((c) => c.kind === "obligation");
  const firstName = me?.display_name || "there";
  const others = members.filter((m) => m.id !== user.id);
  const pendingFrom = notes.next ? notes.pending.find((n) => n.id === notes.next?.id) : null;

  return (
    <Shell active="home" wide>
      <div className="row between">
        <div className="stack" style={{ gap: 4 }}>
          <h1>
            {greeting()}, {firstName}
          </h1>
          <p className="muted">
            {house.waiting.length === 0 ? "Nothing's waiting. Enjoy it." : house.waiting.length === 1 ? "One thing is waiting. No rush." : "A few things are waiting. No rush."}
          </p>
        </div>
        <Link href="/settings" className="av" style={{ background: "var(--accent)", width: 44, height: 44, textDecoration: "none" }} aria-label="Your settings">
          {firstName.slice(0, 1).toUpperCase()}
        </Link>
      </div>

      <div className="split three">
        <section className="stack" aria-label="What's next">
          {notes.ready.length > 0 && (
            <Link href="/notes" className="banner warm">
              <MailIcon />
              <strong style={{ fontWeight: 600 }}>{notes.ready.length === 1 ? "A note is ready to open" : `${notes.ready.length} notes are ready to open`}</strong>
            </Link>
          )}
          {notes.ready.length === 0 && pendingFrom && notes.next && (
            <Link href="/notes" className="banner warm">
              <MailIcon />
              <span style={{ fontWeight: 600 }}>{nameOf(members, pendingFrom.from_id)} left you something</span>
              <span className="small" style={{ marginLeft: "auto" }}>
                {aboutChores(notes.next.remaining)} to open
              </span>
            </Link>
          )}

          <MustDoList items={house.mustDo} members={members} meId={user.id} back="/" />
          {house.mustDo.length === 0 && <MustDosCovered any={anyObligations} />}

          <span className="sec">Up next</span>
          {house.waiting.length ? (
            <FewThenFold
              items={house.waiting}
              show={show}
              label="that can wait"
              render={(c) => <ChoreCard key={c.id} c={c} members={members} meId={user.id} back="/" rooms={house.rooms} flagsLeft={house.flagsLeft} showRoom />}
            />
          ) : (
            <div className="card">
              <p>Nothing’s due right now.</p>
              <Link href="/house" className="link" style={{ alignSelf: "flex-start" }}>
                See the house
              </Link>
            </div>
          )}
        </section>

        <section className="stack" aria-label="Together">
          <div className="card">
            <div className="row between">
              <h2>Together this week</h2>
              <span className="muted small">{members.length === 1 ? "Just you so far" : members.map((m) => m.display_name || "someone").join(" + ")}</span>
            </div>
            <p style={{ fontSize: "1.6em", fontWeight: 700 }}>{house.together}</p>
            <p className="muted small">Everything either of you did counts here. Must-dos too.</p>
          </div>
          {me?.show_streak && (house.streak.days > 0 || house.streak.keepAlive) && (
            <div className="card">
              {house.streak.keepAlive && !house.streak.todayDone ? (
                <p>
                  <strong style={{ fontWeight: 600 }}>Yesterday slipped by. That’s okay.</strong> Do one thing today and your {house.streak.days || ""} day streak keeps going.
                </p>
              ) : (
                <p>
                  <strong style={{ fontWeight: 600 }}>{house.streak.days === 1 ? "1 day" : `${house.streak.days} days`} in a row</strong> someone did something.
                  {house.streak.todayDone ? " Today counts already." : ""}
                </p>
              )}
            </div>
          )}
          {others.length === 0 && (
            <div className="card">
              <h2>Invite your people</h2>
              <p className="muted">
                Share this code: <strong style={{ letterSpacing: "0.1em" }}>{home.join_code}</strong>. They sign in, choose “Join a home”, and type it.
              </p>
            </div>
          )}
        </section>

        <section className="stack" aria-label="Shortcuts">
          <Link href="/house" className="card line" style={{ textDecoration: "none", color: "inherit" }}>
            <h2>House</h2>
            <p className="muted small">Chores by room, and where help matters most</p>
          </Link>
          <Link href="/notes/new" className="card line" style={{ textDecoration: "none", color: "inherit" }}>
            <h2>Leave a note</h2>
            <p className="muted small">Writing, a drawing, a photo or a coupon</p>
          </Link>
          <Link href="/tune" className="card line" style={{ textDecoration: "none", color: "inherit" }}>
            <h2>Tune values</h2>
            <p className="muted small">Rate chores together, a few at a time</p>
          </Link>
        </section>
      </div>
    </Shell>
  );
}

function NotSetUp() {
  return (
    <main className="main">
      <h1>CoHab</h1>
      <p>Almost there. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to the environment, then redeploy.</p>
    </main>
  );
}

function Welcome({ google }: { google: boolean }) {
  return (
    <main className="main">
      <div className="stack" style={{ gap: 6, marginTop: 24 }}>
        <h1>CoHab</h1>
        <p className="muted">Your home, shared. Without it feeling like another chore.</p>
      </div>
      <SignInForm google={google} />
    </main>
  );
}

function Onboarding() {
  return (
    <main className="main">
      <h1>Welcome in</h1>
      <p className="muted">Start a home, or join one someone already made.</p>

      <details className="card line" open>
        <summary>
          <h2>Start a home</h2>
        </summary>
        <form action={createHome} className="form" style={{ marginTop: 12 }}>
          <label className="label" htmlFor="o-me">
            What should we call you?
          </label>
          <input id="o-me" name="display_name" className="field" maxLength={40} autoComplete="given-name" />
          <label className="label" htmlFor="o-name">
            Name the home
          </label>
          <input id="o-name" name="name" className="field" required maxLength={60} placeholder="e.g. Our place" />
          <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="label" style={{ marginBottom: 8 }}>
              Floor plan to start from
            </legend>
            {Object.entries(TEMPLATES).map(([key, t], i) => (
              <label key={key} className="row">
                <input type="radio" name="template" value={key} defaultChecked={i === 0} />
                {t.label}
              </label>
            ))}
          </fieldset>
          <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="label" style={{ marginBottom: 8 }}>
              A few chores to start with (change anything later)
            </legend>
            {STARTER_CHORES.map((c) => (
              <label key={c.name} className="row">
                <input type="checkbox" name="starter" value={c.name} defaultChecked={c.on} />
                {c.name}
                {c.kind === "obligation" && <span className="muted small">must-do</span>}
              </label>
            ))}
          </fieldset>
          <Submit pendingText="Setting up…">Start the home</Submit>
        </form>
      </details>

      <details className="card line">
        <summary>
          <h2>Join a home</h2>
        </summary>
        <div style={{ marginTop: 12 }}>
          <JoinForm />
        </div>
      </details>
    </main>
  );
}
