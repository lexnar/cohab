import { notFound, redirect } from "next/navigation";
import { completeChore, updateTank } from "../../actions";
import { Submit } from "@/components/client";
import { Back, Shell } from "@/components/shell";
import { TankShape } from "@/components/tank-shape";
import { loadHouse, loadMe, loadPets, nameOf } from "@/lib/home";
import { lastDoneLabel } from "@/lib/time";

export const metadata = { title: "Tank · CoHab" };

export default async function TankPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const [house, { tanks }] = await Promise.all([loadHouse(home.id, user.id, members.length), loadPets(home.id)]);
  const t = tanks.find((x) => x.id === id);
  if (!t) notFound();
  const back = `/tank/${id}`;
  const fed = house.chores.find((c) => c.details?.action === "fed" && c.details?.area === t.area);
  const care = house.chores.filter((c) => c.tank_id === id);
  const ids = new Set([...care.map((c) => c.id), fed?.id]);
  const history = house.completions.filter((x) => ids.has(x.chore_id)).slice(0, 20);
  const choreName = (cid: string) => (cid === fed?.id ? "Fed" : care.find((c) => c.id === cid)?.name ?? "");

  return (
    <Shell active="pets">
      <Back href={`/tanks#${encodeURIComponent(t.area || "Other")}`} label="Tanks" />
      <div className="row" style={{ gap: 16, alignItems: "flex-end" }}>
        <TankShape tank={t} max={140} />
        <div className="stack" style={{ gap: 4 }}>
          <h1>{t.name}</h1>
          <span className="muted small">
            {[t.gallons ? `${t.gallons} gal` : "", t.length_in && t.height_in ? `${t.length_in}″ × ${t.height_in}″` : "", t.area, t.stand ? `on the ${t.stand}` : ""].filter(Boolean).join(" · ")}
          </span>
        </div>
      </div>

      <section className="stack">
        {fed && (
          <div className="chore">
            <div className="top">
              <span>
                <span className="name">Fed</span>
                <span className="sub">{fed.lastDone ? `Last ${lastDoneLabel(fed.lastDone)} · ${nameOf(members, fed.lastBy, user.id, fed.lastByName)} (with the ${t.area.toLowerCase()} tanks)` : "Not fed yet"}</span>
              </span>
              <form action={completeChore.bind(null, fed.id, back)} style={{ marginLeft: "auto" }}>
                <Submit className="btn small outline">Fed</Submit>
              </form>
            </div>
          </div>
        )}
        {care.map((c) => (
          <div key={c.id} className="chore">
            <div className="top">
              <span>
                <span className="name">{c.name}</span>
                <span className="sub">{c.lastDone ? `Last done ${lastDoneLabel(c.lastDone)} · ${nameOf(members, c.lastBy, user.id, c.lastByName)}` : "Not logged yet"}</span>
              </span>
              <form action={completeChore.bind(null, c.id, back)} style={{ marginLeft: "auto" }}>
                <Submit className="btn small outline">Done</Submit>
              </form>
            </div>
          </div>
        ))}
      </section>

      <form action={updateTank.bind(null, t.id)} className="card form">
        <h2>Stock</h2>
        <textarea name="stock" className="field" defaultValue={t.stock.join("\n")} aria-label="Stock, one per line" style={{ minHeight: 120 }} />
        <span className="small muted">One per line.</span>
        <h2>Notes</h2>
        <textarea name="notes" className="field" defaultValue={t.notes} aria-label="Notes" />
        <Submit pendingText="Saving…">Save</Submit>
      </form>

      {history.length > 0 && (
        <details className="card">
          <summary>
            <h2>History</h2>
          </summary>
          <ul className="stack" style={{ listStyle: "none", padding: 0, margin: "10px 0 0" }}>
            {history.map((h) => (
              <li key={h.id} className="small">
                {choreName(h.chore_id)} · {lastDoneLabel(h.done_at)} · {nameOf(members, h.user_id, user.id, h.by_name)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Shell>
  );
}
