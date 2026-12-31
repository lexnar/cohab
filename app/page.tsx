import { DisplayPair } from "@/components/pair";
import Link from "next/link";
import { Suspense } from "react";
import { TodayCard } from "@/components/today";
import { DoneToday } from "@/components/done-today";
import { BoardOnHome } from "@/components/board-home";
import { createHome } from "./actions";
import { ChoreCard, FewThenFold, MustDosCovered } from "@/components/chores";
import { MustDoGroups } from "@/components/pets";
import { Submit } from "@/components/client";
import { BillIcon, MailIcon } from "@/components/icons";
import { JoinForm } from "@/components/join";
import { Shell } from "@/components/shell";
import { SignInForm } from "@/components/sign-in";
import { DeadlineBanner } from "@/components/bills";
import { daysUntil, dueLabel, loadBills, money } from "@/lib/bills";
import { aboutChores, groupMustDos, loadHouse, loadMe, loadNotesFor, loadPets, nameOf } from "@/lib/home";
import { supabaseConfigured } from "@/lib/supabase/env";
import { greeting } from "@/lib/time";
import { cookies } from "next/headers";
import { HouseScene } from "@/components/house-scene";
import { PetCards } from "@/components/pet-card";
import { litterCardData, petCardData, tankCardData } from "@/lib/pet-cards";
import { loadLaundry } from "@/lib/laundry";
import { lastDoneLabel } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ setup?: string; who?: string }> }) {
  if (!supabaseConfigured) return <NotSetUp />;
  const { user, me, home, members } = await loadMe();
  if (!user) return <Welcome google who={(await searchParams).who} />;
  if (!home) return <Onboarding problem={(await searchParams).setup} />;

  const beta = (await cookies()).get("cohab-beta")?.value === "1";
  const [house, notes, { pets, tanks }, { bills }] = await Promise.all([loadHouse(home.id, user.id, members.length), loadNotesFor(home.id, user.id), loadPets(home.id), loadBills(home.id)]);
  // Bills to handle by hand soon (not autopay), shared or mine.
  const tankCards = beta ? tankCardData(house.chores, tanks, lastDoneLabel) : [];
  const laundry = beta ? await loadLaundry(home.id, house.chores, lastDoneLabel) : null;
  const litterCards = beta ? litterCardData(house.chores, house.rooms, lastDoneLabel) : [];
  const billsSoon = bills.filter((b) => !b.archived && !b.autopay && b.next_due && (!b.payer || b.payer === user.id) && daysUntil(b.next_due) <= Math.max(b.remind_days, 3));
  const show = me?.one_at_a_time ? 1 : 4;
  const anyObligations = house.chores.some((c) => c.kind === "obligation");
  const firstName = me?.display_name || "there";
  const others = members.filter((m) => m.id !== user.id);
  const pendingFrom = notes.next ? notes.pending.find((n) => n.id === notes.next?.id) : null;

  return (
    <Shell
      active="home"
      wide
      hero={
        beta ? (
          <section className="househero" aria-label="Your house">
            <HouseScene hero homeId={home.id} pets={pets} tanks={tanks} tankStatus={Object.fromEntries(tankCards.map((t) => [t.id, t.status]))} litterStatus={Object.fromEntries(litterCards.map((l) => [l.key, l.status]))} />
            <div className="hero-greet">
              <h1>
                {greeting()}, {firstName}
              </h1>
              <span>{house.waiting.length === 0 ? "Nothing's waiting. Enjoy it." : house.waiting.length === 1 ? "One thing is waiting. No rush." : "A few things are waiting. No rush."}</span>
            </div>
            <Link href="/settings" className="av hero-av" style={{ background: "var(--accent)" }} aria-label="Your settings">
              {firstName.slice(0, 1).toUpperCase()}
            </Link>
            <a href="#main" className="hero-more" aria-label="The rest of Home">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
            </a>
          </section>
        ) : undefined
      }
    >
      {!beta && (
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
      )}

      {beta && <PetCards data={petCardData(house.chores, pets)} tanks={tankCards} laundry={laundry} litter={litterCards} />}

      {(notes.ready.length > 0 || (pendingFrom && notes.next) || billsSoon.length > 0 || bills.some((b) => b.deadline && !b.archived && daysUntil(b.deadline) <= 21)) && (
        <div className="headsup" aria-label="Heads up">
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

          {bills
            .filter((b) => b.deadline && !b.archived && daysUntil(b.deadline) <= 21)
            .map((b) => (
              <DeadlineBanner key={b.id} b={b} link />
            ))}
          {billsSoon.length > 0 && (
            <Link href={billsSoon.length === 1 ? `/bill/${billsSoon[0].id}` : "/bills"} className="banner" style={{ background: "var(--surface)", color: "inherit", border: "2px solid var(--line)" }}>
              <BillIcon />
              <span style={{ fontWeight: 600 }}>{billsSoon.length === 1 ? `${billsSoon[0].name}: ${dueLabel(billsSoon[0].next_due!).replace(/^Due/, "due").replace(/^Was/, "was")}` : `${billsSoon.length} bills coming up`}</span>
              {billsSoon.length === 1 && billsSoon[0].amount != null && (
                <span className="small num" style={{ marginLeft: "auto" }}>
                  {money(billsSoon[0].amount)}
                </span>
              )}
            </Link>
          )}

        </div>
      )}

      <div className="dash">
        <section className="stack dash-now" aria-label="Must-dos">
          <MustDoGroups groups={groupMustDos(house.mustDo, pets)} back="/" />
          {house.mustDo.length === 0 && <MustDosCovered any={anyObligations} />}
          <Link href="/catchup" className="link small" style={{ alignSelf: "flex-start" }}>
            Did something earlier? Catch up
          </Link>
        </section>

        <section className="stack dash-next" aria-label="Up next">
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

        <section className="stack dash-side" aria-label="Today">
          <Suspense fallback={null}>
            <TodayCard homeId={home.id} />
          </Suspense>
          <Suspense fallback={<div className="card"><h2>Done today</h2></div>}>
            <DoneToday homeId={home.id} meId={user.id} members={members} together={house.together} />
          </Suspense>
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
          <Suspense fallback={null}>
            <BoardOnHome homeId={home.id} />
          </Suspense>
          {others.length === 0 && (
            <div className="card">
              <h2>Invite your people</h2>
              <p className="muted">
                Share this code: <strong style={{ letterSpacing: "0.1em" }}>{home.join_code}</strong>. They sign in, choose “Join a home”, and type it.
              </p>
            </div>
          )}
          <div className="shortcuts small">
            <Link href="/notes/new" className="link">Leave a note</Link>
            <Link href="/tune" className="link">Tune values</Link>
          </div>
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

function Welcome({ google, who }: { google: boolean; who?: string }) {
  return (
    <main className="main">
      <div className="stack" style={{ gap: 6, marginTop: 8, alignItems: "center", textAlign: "center" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="CoHab" width={240} height={240} style={{ width: 240, height: 240, borderRadius: 32 }} />
        <p className="muted">Your home, shared. Without it feeling like another chore.</p>
      </div>
      {who && <p className="banner ok">Switching to {who.slice(0, 40)}: sign in once and this screen will remember you.</p>}
      <DisplayPair />
      <SignInForm google={google} />
    </main>
  );
}

function Onboarding({ problem }: { problem?: string }) {
  return (
    <main className="main">
      <div className="stack" style={{ gap: 6, marginTop: 24 }}>
        <h1>You&rsquo;re in</h1>
        <p className="muted">One tap sets up your house. You can change anything later.</p>
      </div>
      {problem && (
        <div className="error stack" style={{ gap: 4 }}>
          <strong>Setup didn&rsquo;t finish. Nothing&rsquo;s broken on your end.</strong>
          <span>Send this to Claude: {problem}</span>
        </div>
      )}
      <form action={createHome}>
        <Submit className="btn primary block" pendingText="Setting up your house…">
          Set up our house
        </Submit>
      </form>
      <p className="muted small">It starts with your traced floor plan and a few everyday chores, like feeding the pets and the dishwasher.</p>
      <details style={{ marginTop: 16 }}>
        <summary className="link">Someone already set it up? Join with their code</summary>
        <div className="card" style={{ marginTop: 10 }}>
          <JoinForm />
        </div>
      </details>
    </main>
  );
}
