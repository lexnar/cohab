import Link from "next/link";
import { redirect } from "next/navigation";
import { catchUp } from "../actions";
import { Submit } from "@/components/client";
import { Back, Shell } from "@/components/shell";
import { groupMustDos, loadHouse, loadMe, loadPets, type ChoreState } from "@/lib/home";
import { todayKey, dayKey } from "@/lib/time";

export const metadata = { title: "Catch up · CoHab" };

// "It got done, nobody tapped it." Tick what happened today and save once.
export default async function CatchUpPage({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const { done } = await searchParams;
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const [house, { pets }] = await Promise.all([loadHouse(home.id, user.id, members.length), loadPets(home.id)]);
  const today = todayKey();
  const loggedToday = house.completions.some((x) => dayKey(x.done_at) === today);

  const regular = house.chores.filter((c) => c.kind === "obligation" && (c.twice || c.every_days != null));
  const ifNeeded = house.chores.filter((c) => c.kind === "obligation" && !c.twice && c.every_days == null);
  const chores = house.chores.filter((c) => c.kind === "chore");
  const dueChores = chores.filter((c) => c.due || c.flaggedBy.length);
  const otherChores = chores.filter((c) => !dueChores.includes(c));

  return (
    <Shell active="home" wide>
      <Back href="/" label="Home" />
      <h1>Catch up on today</h1>
      <p className="muted">Tick whatever already happened, then save once. Anything you don&rsquo;t tick just stays as it was.</p>
      {done != null && (
        <p className="banner ok">{Number(done) ? `Logged ${done === "1" ? "1 thing" : `${done} things`}. Thanks for catching it up.` : "Nothing new to log. All set."}</p>
      )}
      {!loggedToday && done == null && <p className="small muted">Nothing&rsquo;s been logged today yet.</p>}

      <form action={catchUp} className="stack">
        <div className="split">
          <div className="stack">
            {groupMustDos(regular, pets).map((g) => (
              <section key={g.key} className="card stack" style={{ gap: 4 }}>
                <h2>{g.label}</h2>
                {g.items.map((c) => (
                  <Row key={c.id} c={c} who={g.key === "cats" ? pets.find((p) => p.id === c.pet_id)?.name : undefined} />
                ))}
              </section>
            ))}
          </div>
          <div className="stack">
            {dueChores.length > 0 && (
              <section className="card stack" style={{ gap: 4 }}>
                <h2>Chores</h2>
                {dueChores.map((c) => (
                  <Row key={c.id} c={c} />
                ))}
              </section>
            )}
            {otherChores.length > 0 && (
              <details className="card">
                <summary className="link">Something else</summary>
                <div className="stack" style={{ gap: 4, marginTop: 8 }}>
                  {otherChores.map((c) => (
                    <Row key={c.id} c={c} />
                  ))}
                </div>
              </details>
            )}
            {ifNeeded.length > 0 && (
              <details className="card">
                <summary className="link">If-needed meds and extras</summary>
                <div className="stack" style={{ gap: 4, marginTop: 8 }}>
                  {ifNeeded.map((c) => (
                    <Row key={c.id} c={c} />
                  ))}
                </div>
              </details>
            )}
          </div>
        </div>
        <div className="catchbar">
          <Submit pendingText="Saving…">Save what happened</Submit>
          <Link href="/" className="link">
            Never mind
          </Link>
        </div>
      </form>
    </Shell>
  );
}

// One thing to tick. Twice-a-day things get a Morning and an Evening box.
function Row({ c, who }: { c: ChoreState; who?: string }) {
  const name = who && who !== "All cats" ? `${c.name} · ${who}` : c.name;
  if (c.twice) {
    return (
      <div className="catchrow">
        <span>{name}</span>
        <span className="chips">
          {(["am", "pm"] as const).map((s) => (
            <label key={s}>
              <input type="checkbox" name="done" value={`${c.id}:${s}`} className="sr" disabled={c.doneSlots[s]} defaultChecked={false} />
              <span className="chip small-chip" aria-disabled={c.doneSlots[s]}>
                {c.doneSlots[s] ? "✓ " : ""}
                {s === "am" ? "Morning" : "Evening"}
              </span>
            </label>
          ))}
        </span>
      </div>
    );
  }
  const doneToday = c.timesToday > 0;
  return (
    <div className="catchrow">
      <span>
        {name}
        {doneToday && <span className="small muted"> · logged today</span>}
      </span>
      <label>
        <input type="checkbox" name="done" value={c.id} className="sr" />
        <span className="chip small-chip">Done</span>
      </label>
    </div>
  );
}
