import { addChore } from "@/app/actions";
import { Submit } from "./client";
import { INTERVALS } from "@/lib/template";

type Room = { id: string; label: string; floor: string };

// Adding a chore takes a name and nothing else. Everything else is optional and can wait:
// how long it takes and how often it really happens get learned from what you log.
export function QuickAddChore({ rooms, roomId }: { rooms?: Room[]; roomId?: string }) {
  const floors = rooms ? [...new Set(rooms.map((r) => r.floor))] : [];
  return (
    <form action={addChore} className="form" style={{ marginTop: 12 }}>
      {roomId && <input type="hidden" name="room_id" value={roomId} />}
      <div className="row" style={{ gap: 8 }}>
        <input name="name" className="field" required maxLength={80} placeholder="What needs doing?" aria-label="Chore name" style={{ flex: 1 }} />
        <Submit pendingText="Adding…">Add</Submit>
      </div>
      <details>
        <summary className="link small">More, if you want (all optional)</summary>
        <div className="stack" style={{ gap: 8, marginTop: 8 }}>
          {rooms && (
            <select name="room_id" className="field" aria-label="Room" defaultValue="none">
              <option value="none">Not in a room</option>
              {floors.map((f) => (
                <optgroup key={f} label={f}>
                  {rooms
                    .filter((r) => r.floor === f)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          )}
          <select name="every_days" className="field" aria-label="How often" defaultValue="none">
            {INTERVALS.map((i) => (
              <option key={i.label} value={i.days ?? "none"}>
                {i.days == null ? "Not sure yet (learn it from what we log)" : i.label}
              </option>
            ))}
          </select>
          <select name="level" className="field" aria-label="Size" defaultValue="">
            <option value="">Not sure how long (learn it from timing)</option>
            <option value="1">Quick (a few minutes)</option>
            <option value="2">Small (5 to 15 minutes)</option>
            <option value="3">Medium (15 to 45 minutes)</option>
            <option value="4">Big (45 minutes or more)</option>
          </select>
          <label className="row">
            <input type="checkbox" name="kind" value="obligation" /> It&rsquo;s a must-do (pets, meds)
          </label>
        </div>
      </details>
    </form>
  );
}
