import Link from "next/link";
import { redirect } from "next/navigation";
import { rateChore } from "../../actions";
import { Submit } from "@/components/client";
import { loadHouse, loadMe, roomLabel } from "@/lib/home";
import { intervalLabel } from "@/lib/template";
import { LEVELS } from "@/lib/value";

export const metadata = { title: "Rate chores · CoHab" };

const PER_SITTING = 5;

// One chore at a time, five per sitting. "That's enough for now" is always there.
export default async function RatePage({ searchParams }: { searchParams: Promise<{ n?: string; skip?: string; only?: string }> }) {
  const sp = await searchParams;
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const house = await loadHouse(home.id, user.id, members.length);
  const n = Math.max(0, Number(sp.n ?? 0) || 0);
  const skip = (sp.skip ?? "").split(",").filter(Boolean);
  const only = sp.only ? house.chores.find((c) => c.id === sp.only) : null;
  const queue = only ? [only] : house.chores.filter((c) => c.kind === "chore" && c.myRating == null && !skip.includes(c.id));
  const c = queue[0];

  if (!only && (n >= PER_SITTING || !c)) {
    return (
      <main className="main">
        <h1>{c ? "That's five. Nice." : "All rated"}</h1>
        <p className="muted">{c ? "Your answers are saved. Come back to the rest whenever." : "That's everything for now. When everyone has rated a chore, its value updates on its own."}</p>
        {c && (
          <Link href={`/tune/rate?n=0${skip.length ? `&skip=${skip.join(",")}` : ""}`} className="btn outline">
            Do 5 more
          </Link>
        )}
        <Link href="/tune" className="btn primary">
          Done for now
        </Link>
      </main>
    );
  }

  const room = house.rooms.find((r) => r.id === c.room_id);
  const back = only ? `/chore/${only.id}` : "";

  return (
    <main className="main">
      <div className="row between" style={{ minHeight: 44 }}>
        <Link href={only ? `/chore/${only.id}` : "/tune"} className="link" style={{ fontWeight: 500 }}>
          That&apos;s enough for now
        </Link>
        {!only && (
          <span className="dots" aria-label={`${n + 1} of ${PER_SITTING}`}>
            {Array.from({ length: PER_SITTING }, (_, i) => (
              <i key={i} className={i <= n ? "f" : ""} />
            ))}
          </span>
        )}
      </div>
      <div className="stack" style={{ gap: 6 }}>
        <p className="muted small">{members.length > 1 ? "Only you see your answer until everyone has rated this one" : "Rate it now; once others join they'll rate it too"}</p>
        <h1>How much does this take out of you?</h1>
      </div>
      <div className="card">
        <span style={{ fontSize: "1.25em", fontWeight: 700 }}>{c.name}</span>
        <span className="muted small">
          {room ? `${roomLabel(room)} · ` : ""}
          {intervalLabel(c.every_days)}
        </span>
      </div>

      <form action={rateChore} className="form">
        <input type="hidden" name="chore_id" value={c.id} />
        <input type="hidden" name="n" value={n} />
        <input type="hidden" name="skip" value={skip.join(",")} />
        <input type="hidden" name="back" value={back} />
        <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="sr">How much it takes out of you</legend>
          {LEVELS.map((l) => (
            <label key={l.level}>
              <input type="radio" name="level" value={l.level} className="sr" required defaultChecked={c.myRating === l.level} />
              <span className="opt">
                <span className="bars" aria-hidden>
                  {[1, 2, 3, 4].map((i) => (
                    <i key={i} className={i <= l.level ? "f" : ""} />
                  ))}
                </span>
                <span>
                  <span style={{ display: "block", fontWeight: 600, fontSize: "1.05em" }}>{l.name}</span>
                  <span className="muted small">{l.hint}</span>
                </span>
              </span>
            </label>
          ))}
        </fieldset>
        <label className="label" htmlFor="why">
          Why? (optional, one line)
        </label>
        <input id="why" name="reason" className="field" maxLength={140} />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 10 }}>
          {only ? (
            <Link href={`/chore/${only.id}`} className="btn">
              Cancel
            </Link>
          ) : (
            <Link href={`/tune/rate?n=${n}&skip=${[...skip, c.id].join(",")}`} className="btn">
              Skip
            </Link>
          )}
          <Submit>{only ? "Save" : "Next"}</Submit>
        </div>
      </form>
    </main>
  );
}
