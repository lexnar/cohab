import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronIcon } from "@/components/icons";
import { Shell } from "@/components/shell";
import { loadHouse, loadMe } from "@/lib/home";

export const metadata = { title: "Tune · CoHab" };

// Tuning values together: rate privately, then talk over the ones you see differently.
export default async function TunePage() {
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const house = await loadHouse(home.id, user.id, members.length);
  const chores = house.chores.filter((c) => c.kind === "chore");
  const unrated = chores.filter((c) => c.myRating == null);
  const talk = chores.filter((c) => c.farApart);
  const settled = chores.filter((c) => c.settled);
  const waitingOnOthers = chores.filter((c) => c.myRating != null && !c.farApart && !c.settled && members.length > 1).length;

  return (
    <Shell active="tune">
      <div className="stack" style={{ gap: 4 }}>
        <h1>Tune values</h1>
        <p className="muted">How much each chore takes out of each of you. It decides what chores are worth, behind the scenes.</p>
      </div>

      <section className="card line">
        <h2>Rate chores</h2>
        {unrated.length ? (
          <>
            <p className="muted">
              {unrated.length === 1 ? "1 chore" : `${unrated.length} chores`} you haven&apos;t rated. Five at a time, stop whenever. Only you see your answers until everyone has rated.
            </p>
            <Link href="/tune/rate" className="btn primary">
              Rate a few
            </Link>
          </>
        ) : (
          <p className="muted">You&apos;ve rated everything. New chores show up here when they&apos;re added.</p>
        )}
        {waitingOnOthers > 0 && <p className="muted small">Waiting on the others for {waitingOnOthers === 1 ? "1 chore" : `${waitingOnOthers} chores`}.</p>}
      </section>

      <section className="stack">
        <span className="sec">You see these differently</span>
        {talk.length ? (
          talk.map((c) => (
            <Link key={c.id} href={`/tune/${c.id}`} className="chore" style={{ textDecoration: "none", color: "inherit" }}>
              <span className="top">
                <span>
                  <span className="name">{c.name}</span>
                  <span className="sub">{c.talk_in_person ? "Saved to talk about in person" : "No rush. Until it's settled, it counts as the middle."}</span>
                </span>
                <span style={{ marginLeft: "auto" }}>
                  <ChevronIcon />
                </span>
              </span>
            </Link>
          ))
        ) : (
          <p className="muted">Nothing to talk over right now.</p>
        )}
      </section>

      {settled.length > 0 && (
        <details>
          <summary className="fold">
            <span>{settled.length} settled together</span>
          </summary>
          <div className="stack" style={{ marginTop: 10 }}>
            {settled.map((c) => (
              <Link key={c.id} href={`/tune/${c.id}`} className="link">
                {c.name}
              </Link>
            ))}
          </div>
        </details>
      )}
    </Shell>
  );
}
