import Link from "next/link";
import { redirect } from "next/navigation";
import { addChore } from "../actions";
import { ChoreCard, FewThenFold } from "@/components/chores";
import { Submit } from "@/components/client";
import { FloorMap, HeatLegend } from "@/components/floor-map";
import { Shell } from "@/components/shell";
import { loadHouse, loadMe, roomLabel } from "@/lib/home";
import { INTERVALS } from "@/lib/template";
import type { ItemRow } from "@/lib/furniture";
import type { MarkerRow } from "@/lib/markers";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "House · CoHab" };

export default async function HousePage({ searchParams }: { searchParams: Promise<{ floor?: string; things?: string; saved?: string }> }) {
  const { user, me, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const house = await loadHouse(home.id, user.id, members.length);
  const { floor: floorId, things, saved } = await searchParams;
  const floor = house.floors.find((f) => f.id === floorId) ?? house.floors[0];
  const rooms = floor ? house.rooms.filter((r) => r.floor_id === floor.id) : [];
  const showThings = things !== "off";
  const db = await createClient();
  const [{ data: markerRows }, { data: itemRows }] =
    floor && showThings
      ? await Promise.all([
          db.from("markers").select("id, floor_id, kind, label, notes, target, x, y").eq("floor_id", floor.id),
          db.from("furniture").select("id, floor_id, kind, label, x, y, w, h, link, notes").eq("floor_id", floor.id),
        ])
      : [{ data: [] }, { data: [] }];
  const showHeat = me?.show_heat ?? true;

  // The one room where help matters most, anywhere in the house.
  const topRoomId = Object.entries(house.heat).find(([, h]) => h === "most")?.[0];
  const topRoom = house.rooms.find((r) => r.id === topRoomId);
  const counts: Record<string, number> = {};
  for (const c of house.waiting) if (c.room_id) counts[c.room_id] = (counts[c.room_id] ?? 0) + 1;
  const onFloor = house.waiting.filter((c) => rooms.some((r) => r.id === c.room_id));
  const nowhere = house.chores.filter((c) => !c.room_id && !c.tank_id && !c.pet_id && !c.details?.area);

  return (
    <Shell active="house" wide>
      <div className="row between wrap">
        <div className="stack" style={{ gap: 4 }}>
          <h1>House</h1>
          <p className="muted">Tap a room to see what it needs.</p>
        </div>
        <Link href={`/house/edit${floor ? `?floor=${floor.id}` : ""}`} className="btn small">
          Edit the floor plan
        </Link>
      </div>
      {house.floors.length > 1 && (
        <nav className="chips" aria-label="Floors">
          {house.floors.map((f) => (
            <Link key={f.id} href={`/house?floor=${f.id}`} className="chip" aria-current={f.id === floor?.id ? "page" : undefined}>
              {f.name}
            </Link>
          ))}
        </nav>
      )}

      <div className="split">
        <section className="stack">
          {showHeat && topRoom && (
            <Link href={`/room/${topRoom.id}`} className="banner quiet">
              <span style={{ flex: "none", width: 12, height: 12, borderRadius: "50%", background: "#d98a3d" }} />
              <span>
                <strong style={{ fontWeight: 600 }}>One thing in {topRoom.name || `room ${topRoom.number}`}</strong> would help most right now.
              </span>
            </Link>
          )}
          {saved && <p className="banner ok">Floor plan saved.</p>}
          {floor ? <FloorMap floor={floor} rooms={rooms} heat={showHeat ? house.heat : null} counts={counts} markers={(markerRows ?? []) as MarkerRow[]} items={(itemRows ?? []) as ItemRow[]} /> : <p className="muted">No floors yet.</p>}
          <Link href={`/house?floor=${floor?.id ?? ""}${showThings ? "&things=off" : ""}`} className="link small" style={{ alignSelf: "flex-start" }}>
            {showThings ? "Hide furniture and marked things" : "Show furniture and marked things"}
          </Link>
          {showHeat && (
            <>
              <HeatLegend />
              <p className="muted small">Heat shows where help matters, not how far behind anyone is. Must-dos never count toward it.</p>
            </>
          )}
        </section>

        <section className="stack">
          <span className="sec">Waiting on this floor</span>
          {onFloor.length ? (
            <FewThenFold
              items={onFloor}
              show={me?.one_at_a_time ? 1 : 3}
              label="that can wait"
              render={(c) => <ChoreCard key={c.id} c={c} members={members} meId={user.id} back={`/house?floor=${floor?.id ?? ""}`} rooms={house.rooms} flagsLeft={house.flagsLeft} showRoom />}
            />
          ) : (
            <p className="muted">Nothing waiting on this floor.</p>
          )}

          {nowhere.length > 0 && (
            <details>
              <summary className="fold">
                <span>{nowhere.length === 1 ? "1 chore" : `${nowhere.length} chores`} not in a room yet</span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden>
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </summary>
              <div className="stack" style={{ marginTop: 10 }}>
                <p className="muted small">Open a room on the map to put chores there, so the heat map can show where they are.</p>
                {nowhere.map((c) => (
                  <ChoreCard key={c.id} c={c} members={members} meId={user.id} back="/house" flagsLeft={house.flagsLeft} />
                ))}
              </div>
            </details>
          )}

          <details className="card line">
            <summary>
              <h2>Add a chore</h2>
            </summary>
            <form action={addChore} className="form" style={{ marginTop: 12 }}>
              <input name="name" className="field" required maxLength={80} placeholder="What needs doing?" aria-label="Chore name" />
              <select name="room_id" className="field" aria-label="Room" defaultValue="none">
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
        </section>
      </div>
    </Shell>
  );
}
