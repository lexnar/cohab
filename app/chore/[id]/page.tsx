import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { archiveChore, undoCompletion, updateChore } from "../../actions";
import { CopyButton, Submit } from "@/components/client";
import { WriteTagButton } from "@/components/nfc-write";
import { headers } from "next/headers";
import { Back, Shell } from "@/components/shell";
import { loadHouse, loadMe, nameOf, roomLabel } from "@/lib/home";
import { INTERVALS } from "@/lib/template";
import { lastDoneLabel } from "@/lib/time";
import { SIZE_NAMES } from "@/lib/value";

export const metadata = { title: "Chore · CoHab" };

export default async function ChorePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { id } = await params;
  const { saved } = await searchParams;
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const house = await loadHouse(home.id, user.id, members.length);
  const c = house.chores.find((x) => x.id === id);
  if (!c) notFound();
  const history = house.completions.filter((x) => x.chore_id === id).slice(0, 25);
  const room = house.rooms.find((r) => r.id === c.room_id);
  const rated = c.kind === "obligation" || c.myRating != null;
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? "cohabapp.vercel.app"}`;

  return (
    <Shell active="house">
      <Back href={room ? `/room/${room.id}` : "/house"} label={room ? roomLabel(room) : "House"} />
      <h1>{c.name}</h1>
      {saved && <p className="banner ok">Saved.</p>}

      <section className="card stack">
        <h2>History</h2>
        {history.length ? (
          <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {history.map((h) => (
              <li key={h.id} className="row between">
                <span>
                  {lastDoneLabel(h.done_at)} · {nameOf(members, h.user_id, user.id)}
                </span>
                {h.user_id === user.id && (
                  <form action={undoCompletion.bind(null, h.id, `/chore/${id}`)}>
                    <Submit className="link small">
                      Undo
                    </Submit>
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Not done yet.</p>
        )}
      </section>

      <form action={updateChore.bind(null, c.id)} className="card line form">
        <h2>Details</h2>
        <label className="label" htmlFor="c-name">
          Name
        </label>
        <input id="c-name" name="name" className="field" required maxLength={80} defaultValue={c.name} />
        <label className="label" htmlFor="c-room">
          Room
        </label>
        <select id="c-room" name="room_id" className="field" defaultValue={c.room_id ?? "none"}>
          <option value="none">Not in a room</option>
          {house.floors.map((f) => (
            <optgroup key={f.id} label={f.name}>
              {house.rooms
                .filter((r) => r.floor_id === f.id && r.kind === "room")
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {roomLabel(r)}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <label className="label" htmlFor="c-every">
          How often
        </label>
        <select id="c-every" name="every_days" className="field" defaultValue={c.every_days ?? "none"}>
          {INTERVALS.map((i) => (
            <option key={i.label} value={i.days ?? "none"}>
              {i.label}
            </option>
          ))}
          {c.every_days != null && !INTERVALS.some((i) => i.days === c.every_days) && <option value={c.every_days}>Every {c.every_days} days</option>}
        </select>
        <label className="label" htmlFor="c-level">
          Size to start with
        </label>
        <select id="c-level" name="level" className="field" defaultValue={String(c.level)}>
          {[1, 2, 3, 4].map((l) => (
            <option key={l} value={l}>
              {SIZE_NAMES[l]}
            </option>
          ))}
        </select>
        <p className="muted small">Once everyone has rated it under Tune, your ratings decide its value instead.</p>
        <label className="row">
          <input type="checkbox" name="kind" value="obligation" defaultChecked={c.kind === "obligation"} /> It’s a must-do (pets, meds). Must-dos are never part of rewards.
        </label>
        <details>
          <summary className="link">Set an exact value</summary>
          <div className="stack" style={{ marginTop: 8 }}>
            <p className="muted small">Overrides sizes and ratings. Leave empty to let ratings decide. For reference: quick 1, small 2, medium 4, big 8.</p>
            <input name="custom_value" type="number" min={1} max={40} className="field" defaultValue={c.custom_value ?? ""} aria-label="Exact value" />
          </div>
        </details>
        <Submit pendingText="Saving…">Save</Submit>
      </form>

      {!rated && (
        <Link href={`/tune/rate?only=${c.id}`} className="btn outline">
          Rate how much this takes out of you
        </Link>
      )}
      {c.farApart && (
        <Link href={`/tune/${c.id}`} className="btn outline">
          You see this one differently. Talk it over
        </Link>
      )}

      <details className="card">
        <summary>
          <h2>NFC tag for this chore</h2>
        </summary>
        <div className="stack" style={{ gap: 6, marginTop: 10 }}>
          <span className="small muted">On your phone in Chrome, tap Write to a tag and hold a sticker to the back of the phone. (Or copy the address into NFC Tools.) Tapping the tag logs this chore, with Undo right after. Good for places that aren&rsquo;t on the floor plan.</span>
          <div className="row wrap">
            <code style={{ fontSize: 13, overflowWrap: "anywhere" }}>{`${origin}/tap/${c.id}`}</code>
            <CopyButton text={`${origin}/tap/${c.id}`} label="Copy" />
            <WriteTagButton url={`${origin}/tap/${c.id}`} />
          </div>
        </div>
      </details>

      <form action={archiveChore.bind(null, c.id)}>
        <Submit className="link">
          Remove this chore
        </Submit>
      </form>
    </Shell>
  );
}
