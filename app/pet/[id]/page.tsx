import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { addMeasure, completeChore, updatePet } from "../../actions";
import { Submit } from "@/components/client";
import { GrowthChart, PetPhoto, RecentMeasures, PillDot, TaskRow, ageText } from "@/components/pets";
import { Back, Shell } from "@/components/shell";
import { loadHouse, loadMe, loadPets, nameOf } from "@/lib/home";
import { dayKey, lastDoneLabel, todayKey } from "@/lib/time";
import { loadSigns } from "@/lib/signs";
import { cookies } from "next/headers";
import { PetPortrait, PORTRAITS } from "@/components/crew-scene";

export const metadata = { title: "Pet · CoHab" };

export default async function PetPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ chart?: string }> }) {
  const { id } = await params;
  const { chart } = await searchParams;
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const [house, { pets, measures }, allSigns] = await Promise.all([loadHouse(home.id, user.id, members.length), loadPets(home.id), loadSigns(home.id)]);
  const signs = allSigns.filter((s) => s.pet_id === id && s.kind === "sign");
  const pet = pets.find((p) => p.id === id);
  if (!pet) notFound();
  const tasks = house.chores.filter((c) => c.pet_id === id);
  const daily = tasks.filter((c) => c.every_days === 1);
  const preventive = tasks.filter((c) => c.every_days != null && c.every_days > 1);
  const ifNeeded = tasks.filter((c) => c.every_days == null);
  const mine = measures.filter((m) => m.pet_id === id);
  const metric = chart === "height" ? "inches" : "kg";
  const back = `/pet/${id}`;
  const daysUntil = (last: string | null, every: number) => {
    if (!last) return 0;
    const next = new Date(new Date(last).getTime() + every * 86400000);
    return Math.round((new Date(`${dayKey(next)}T12:00:00Z`).getTime() - new Date(`${todayKey()}T12:00:00Z`).getTime()) / 86400000);
  };

  const artKey = pet.name.toLowerCase();
  const portrait = (await cookies()).get("cohab-beta")?.value === "1" && !!PORTRAITS[artKey];
  const facts = [pet.species !== "Group" ? pet.species : "", ageText(pet.born)].filter(Boolean).join(" · ");

  return (
    <Shell active="pets">
      <Back href={pet.species === "Cat" || pet.species === "Group" ? "/pets/cats" : "/pets"} label={pet.species === "Cat" || pet.species === "Group" ? "The cats" : "Pets"} />
      {portrait ? (
        <PetPortrait artKey={artKey}>
          <h1>{pet.name}</h1>
          {facts && <span className="np-sub">{facts}</span>}
          {(pet.spot || pet.bowl) && (
            <span className="np-chips">
              {pet.spot && <span>Eats: {pet.spot}</span>}
              {pet.bowl && <span>Bowl: {pet.bowl}</span>}
            </span>
          )}
        </PetPortrait>
      ) : (
      <div className="row" style={{ gap: 14 }}>
        <PetPhoto pet={pet} size={88} />
        <div className="stack" style={{ gap: 4 }}>
          <h1>{pet.name}</h1>
          <span className="muted">{[pet.species !== "Group" ? pet.species : "", ageText(pet.born)].filter(Boolean).join(" · ")}</span>
          {pet.spot && <span className="small muted">Eats: {pet.spot}</span>}
          {pet.bowl && <span className="small muted">Bowl: {pet.bowl}</span>}
        </div>
      </div>
      )}

      {daily.length > 0 && (
        <section className="stack">
          <span className="sec">Every day</span>
          {daily.map((c) => (
            <div key={c.id} className="stack" style={{ gap: 4 }}>
              <TaskRow c={c} members={members} meId={user.id} back={back} />
              {c.twice && (
                <span className="small muted" style={{ paddingLeft: 6 }}>
                  Today: morning {c.doneSlots.am ? "done" : "not yet"} · evening {c.doneSlots.pm ? "done" : "not yet"}
                </span>
              )}
            </div>
          ))}
        </section>
      )}

      {preventive.length > 0 && (
        <section className="card stack">
          <h2>Preventatives</h2>
          {preventive.map((c) => {
            const left = daysUntil(c.lastDone, c.every_days!);
            const pct = c.lastDone ? Math.max(0, Math.min(100, 100 - (left / c.every_days!) * 100)) : 100;
            return (
              <div key={c.id} className="stack" style={{ gap: 6 }}>
                <div className="row between wrap">
                  <span className="row" style={{ gap: 8 }}>
                    <PillDot color={c.details.color} />
                    <strong style={{ fontWeight: 600 }}>{c.name}</strong>
                  </span>
                  <span className="small muted">{!c.lastDone ? "No date yet" : left > 0 ? `next in ${left} ${left === 1 ? "day" : "days"}` : left === 0 ? "due today" : "ready whenever"}</span>
                </div>
                <span className="meter" aria-hidden>
                  <span style={{ width: `${pct}%` }} />
                </span>
                <div className="row between wrap">
                  <span className="small muted">
                    {c.lastDone ? `Last given ${lastDoneLabel(c.lastDone)} · ${nameOf(members, c.lastBy, user.id, c.lastByName)}` : "Not given yet"}
                    {c.details.note ? ` · ${c.details.note}` : ""}
                  </span>
                  <form action={completeChore.bind(null, c.id, back)}>
                    <Submit className="btn small outline">Given today</Submit>
                  </form>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {ifNeeded.length > 0 && (
        <details className="card">
          <summary>
            <h2>If needed</h2>
            <span className="small muted">{ifNeeded.map((c) => c.name).join(", ")}</span>
          </summary>
          <div className="stack" style={{ marginTop: 10 }}>
            {ifNeeded.map((c) => (
              <div key={c.id} className="row between wrap">
                <span>
                  <span className="row" style={{ gap: 8 }}>
                    <PillDot color={c.details.color} />
                    <strong style={{ fontWeight: 600 }}>{c.name}</strong>
                  </span>
                  <span className="small muted" style={{ display: "block" }}>
                    {[c.details.amount, c.details.note, c.details.exp ? `use by ${c.details.exp}` : ""].filter(Boolean).join(" · ")}
                  </span>
                  {c.lastDone && <span className="small muted">Last given {lastDoneLabel(c.lastDone)}</span>}
                </span>
                <form action={completeChore.bind(null, c.id, back)}>
                  <Submit className="btn small">Gave one</Submit>
                </form>
              </div>
            ))}
          </div>
        </details>
      )}

      {signs.length > 0 && (
        <section className="card stack">
          <div className="row between">
            <h2>Signs</h2>
            <span className="row" style={{ gap: 8 }}>
              <Link href={`/signs/practice?who=${id}`} className="btn small outline">
                Practice
              </Link>
              <Link href={`/signs?who=${id}`} className="btn small">
                All {signs.length}
              </Link>
            </span>
          </div>
          <div className="chips">
            {signs.slice(0, 8).map((s) => (
              <Link key={s.id} href={`/sign/${s.id}`} className="chip">
                {s.meaning}
              </Link>
            ))}
          </div>
        </section>
      )}

      {mine.length > 0 && (
        <section className="card stack">
          <div className="row between">
            <h2>Growth</h2>
            <nav className="chips" aria-label="Chart">
              <Link href={back} className="chip" aria-current={metric === "kg" ? "page" : undefined} style={{ minHeight: 36 }}>
                Weight
              </Link>
              <Link href={`${back}?chart=height`} className="chip" aria-current={metric === "inches" ? "page" : undefined} style={{ minHeight: 36 }}>
                Height
              </Link>
            </nav>
          </div>
          <GrowthChart pet={pet} measures={mine} metric={metric} />
          <details>
            <summary className="link">Recent measurements</summary>
            <RecentMeasures measures={mine} />
          </details>
          <details>
            <summary className="link">Add a weight or height</summary>
            <form action={addMeasure.bind(null, pet.id)} className="form" style={{ marginTop: 8 }}>
              <select name="dog" className="field" aria-label="Who" defaultValue={pet.name}>
                {[...new Set([pet.name, ...(pet.extra?.siblings ?? []), ...mine.map((m) => m.dog)])].map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
              <input name="date" type="date" className="field" defaultValue={todayKey()} aria-label="Date" />
              <div className="row">
                <input name="weight" type="number" step="0.1" min="0" className="field" placeholder="Weight" aria-label="Weight" />
                <select name="unit" className="field" style={{ width: 90 }} aria-label="Unit">
                  <option>lb</option>
                  <option>kg</option>
                </select>
              </div>
              <input name="inches" type="number" step="0.125" min="0" className="field" placeholder="Height in inches (optional)" aria-label="Height in inches" />
              <input name="note" className="field" maxLength={140} placeholder="Note (a note alone is fine if there's no number yet)" aria-label="Note" />
              <Submit pendingText="Saving…">Add it</Submit>
            </form>
          </details>
        </section>
      )}

      <details className="card">
        <summary>
          <h2>Notes</h2>
        </summary>
        <form action={updatePet.bind(null, pet.id)} className="form" style={{ marginTop: 10 }}>
          <textarea name="notes" className="field" defaultValue={pet.notes} aria-label="Notes" />
          <input name="spot" className="field" defaultValue={pet.spot} placeholder="Where they eat" aria-label="Where they eat" />
          <input name="bowl" className="field" defaultValue={pet.bowl} placeholder="Their bowl" aria-label="Their bowl" />
          <Submit pendingText="Saving…">Save</Submit>
        </form>
      </details>
    </Shell>
  );
}
