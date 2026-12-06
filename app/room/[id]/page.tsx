import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { addChore, assignRoom, renameRoom } from "../../actions";
import { ChoreCard, FewThenFold, MustDoList, MustDosCovered } from "@/components/chores";
import { Submit } from "@/components/client";
import { Back, Shell } from "@/components/shell";
import { loadHouse, loadMe, roomLabel } from "@/lib/home";
import { INTERVALS } from "@/lib/template";

export const metadata = { title: "Room · CoHab" };

export default async function RoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, me, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const house = await loadHouse(home.id, user.id, members.length);
  const room = house.rooms.find((r) => r.id === id);
  if (!room) notFound();
  const floor = house.floors.find((f) => f.id === room.floor_id);
  const here = house.chores.filter((c) => c.room_id === id);
  const waiting = here.filter((c) => c.kind === "chore" && (c.due || c.flaggedBy.length)).sort((a, b) => b.value - a.value);
  const resting = here.filter((c) => c.kind === "chore" && !waiting.includes(c));
  const mustDo = here.filter((c) => c.kind === "obligation" && c.due);
  const back = `/room/${id}`;
  const unplaced = house.chores.filter((c) => !c.room_id && !c.tank_id && !c.pet_id && !c.details?.area);

  return (
    <Shell active="house">
      <Back href={`/house?floor=${room.floor_id}`} label="House" />
      <div className="stack" style={{ gap: 4 }}>
        <h1>{roomLabel(room)}</h1>
        <p className="muted">
          {floor?.name}
          {waiting.length ? ` · ${waiting.length === 1 ? "1 thing" : `${waiting.length} things`} would help` : " · all calm"}
        </p>
      </div>

      {!room.name && (
        <form action={renameRoom.bind(null, room.id)} className="card line form">
          <label className="label" htmlFor="rn">
            What is this room?
          </label>
          <div className="row">
            <input id="rn" name="name" className="field" maxLength={40} required placeholder="e.g. Kitchen" />
            <Submit className="btn primary">Save</Submit>
          </div>
        </form>
      )}

      <MustDoList items={mustDo} members={members} meId={user.id} back={back} />
      {mustDo.length === 0 && waiting.length > 0 && <MustDosCovered any={house.chores.some((c) => c.kind === "obligation")} />}

      {waiting.length > 0 && <p className="muted">Any one of these helps. The rest can wait.</p>}
      <FewThenFold
        items={waiting}
        show={me?.one_at_a_time ? 1 : 3}
        label="that can wait"
        render={(c) => <ChoreCard key={c.id} c={c} members={members} meId={user.id} back={back} flagsLeft={house.flagsLeft} />}
      />
      {house.flagsLeft < 3 && (
        <p className="muted small center">
          You have {house.flagsLeft} &ldquo;bugging me&rdquo; {house.flagsLeft === 1 ? "flag" : "flags"} left. They come back as things get done.
        </p>
      )}

      {resting.length > 0 && (
        <details>
          <summary className="fold">
            <span>{resting.length} done recently or not due</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden>
              <path d="M6 9l6 6 6-6" />
            </svg>
          </summary>
          <div className="stack" style={{ marginTop: 10 }}>
            {resting.map((c) => (
              <ChoreCard key={c.id} c={c} members={members} meId={user.id} back={back} flagsLeft={house.flagsLeft} />
            ))}
          </div>
        </details>
      )}

      {unplaced.length > 0 && (
        <details className="card line">
          <summary>
            <h2>Put chores in this room</h2>
            <p className="muted small">{unplaced.length === 1 ? "1 chore isn't" : `${unplaced.length} chores aren't`} in a room yet</p>
          </summary>
          <div className="stack" style={{ marginTop: 10 }}>
            {unplaced.map((c) => (
              <form key={c.id} action={assignRoom.bind(null, c.id, room.id)} className="row between">
                <span>{c.name}</span>
                <Submit className="btn small outline">
                  Put it here
                </Submit>
              </form>
            ))}
          </div>
        </details>
      )}

      <details className="card line">
        <summary>
          <h2>Add a chore to this room</h2>
        </summary>
        <form action={addChore} className="form" style={{ marginTop: 12 }}>
          <input type="hidden" name="room_id" value={room.id} />
          <input name="name" className="field" required maxLength={80} placeholder="What needs doing?" aria-label="Chore name" />
          <select name="every_days" className="field" aria-label="How often" defaultValue="7">
            {INTERVALS.map((i) => (
              <option key={i.label} value={i.days ?? "none"}>
                {i.label}
              </option>
            ))}
          </select>
          <select name="level" className="field" aria-label="Size" defaultValue="2">
            <option value="1">Quick (a few minutes)</option>
            <option value="2">Small (5 to 15 minutes)</option>
            <option value="3">Medium (15 to 45 minutes)</option>
            <option value="4">Big (45 minutes or more)</option>
          </select>
          <label className="row">
            <input type="checkbox" name="kind" value="obligation" /> It’s a must-do (pets, meds)
          </label>
          <Submit pendingText="Adding…">Add it</Submit>
        </form>
      </details>

      {room.name && (
        <details>
          <summary className="link">Rename this room</summary>
          <form action={renameRoom.bind(null, room.id)} className="row" style={{ marginTop: 8 }}>
            <input name="name" className="field" maxLength={40} defaultValue={room.name} aria-label="Room name" />
            <Submit className="btn">Save</Submit>
          </form>
        </details>
      )}
      <Link href="/house" className="sr">
        Back to the house
      </Link>
    </Shell>
  );
}
