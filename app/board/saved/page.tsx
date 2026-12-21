import { redirect } from "next/navigation";
import { forgetBoard, keepBoard, restoreBoard } from "../../board-actions";
import { Submit } from "@/components/client";
import { Back, Shell } from "@/components/shell";
import { boardHistory } from "@/lib/board";
import { loadMe, nameOf } from "@/lib/home";

export const metadata = { title: "Saved boards · CoHab" };

const when = (iso: string) => new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

type Row = Awaited<ReturnType<typeof boardHistory>>[number];

function Grid({ list, kept, who }: { list: Row[]; kept: boolean; who: (id: string) => string }) {
  return (
    <div className="board-grid">
      {list.map((r) => (
        <figure key={r.id} className="card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {r.url && <img src={r.url} alt={`Board from ${when(r.updated_at)}`} />}
          <figcaption className="small muted">
            {when(r.updated_at)}
            {r.by_id ? ` · ${who(r.by_id)}` : ""}
          </figcaption>
          <div className="row wrap" style={{ gap: 6 }}>
            <form action={restoreBoard.bind(null, r.id)}>
              <Submit className="btn small outline">Put it back up</Submit>
            </form>
            {!kept && (
              <form action={keepBoard.bind(null, r.id)}>
                <Submit className="btn small outline">Keep</Submit>
              </form>
            )}
            <form action={forgetBoard.bind(null, r.id)}>
              <Submit className="link small">Delete</Submit>
            </form>
          </div>
        </figure>
      ))}
    </div>
  )
}

export default async function SavedBoards() {
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const rows = await boardHistory(home.id);
  const saved = rows.filter((r) => r.state === "saved");
  const cleared = rows.filter((r) => r.state === "cleared");
  return (
    <Shell active="home">
      <Back href="/board" label="Board" />
      <h1>Saved boards</h1>
      {saved.length === 0 && cleared.length === 0 && <p className="muted">Nothing saved yet. &ldquo;Save a copy&rdquo; on the board keeps one here, and anything cleared stays here for 30 days.</p>}
      {saved.length > 0 && (
        <section className="stack">
          <h2>Kept</h2>
          <Grid list={saved} kept who={(id) => nameOf(members, id, user.id, "")} />
        </section>
      )}
      {cleared.length > 0 && (
        <section className="stack">
          <h2>Cleared lately</h2>
          <p className="muted small" style={{ marginTop: -6 }}>Kept for 30 days after clearing, in case.</p>
          <Grid list={cleared} kept={false} who={(id) => nameOf(members, id, user.id, "")} />
        </section>
      )}
    </Shell>
  );
}
