"use client";

import { useActionState, useState } from "react";
import { deleteEvent, saveEvent, saveWeatherPlace, setCalendarShown, type EventState, type PlaceState } from "@/app/calendar-actions";
import { Submit } from "./client";

type Cal = { id: string; name: string; color: string; primary: boolean };
type Ev = { key: string; sourceId: string; title: string; allDay: boolean; date: string; endDate: string; start: string; end: string; location: string; notes: string; calendar: string; recurring: boolean };

export function EventForm({ calendars, event, date, back }: { calendars: Cal[]; event?: Ev; date: string; back: string }) {
  const [state, action] = useActionState<EventState, FormData>(saveEvent, null);
  const [allDay, setAllDay] = useState(event?.allDay ?? false);
  const [sure, setSure] = useState(false);
  const firstCal = calendars.find((c) => c.primary)?.id ?? calendars[0]?.id;

  return (
    <>
      <form action={action} className="card stack">
        {event && <input type="hidden" name="key" value={event.key} />}
        <label className="stack" style={{ gap: 4 }}>
          <span>What</span>
          <input className="field" name="title" defaultValue={event?.title} required maxLength={200} autoFocus={!event} placeholder="Vet appointment, date night…" />
        </label>

        {event ? (
          <p className="muted small">On {event.calendar}</p>
        ) : (
          calendars.length > 1 && (
            <label className="stack" style={{ gap: 4 }}>
              <span>Calendar</span>
              <select className="field" name="source" defaultValue={firstCal}>
                {calendars.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )
        )}
        {!event && calendars.length === 1 && <input type="hidden" name="source" value={firstCal} />}

        <label className="row">
          <input type="checkbox" name="allDay" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
          <span>All day</span>
        </label>

        <div className="cal-form-row">
          <label className="stack" style={{ gap: 4 }}>
            <span>{allDay ? "From" : "Day"}</span>
            <input className="field" type="date" name="date" defaultValue={event?.date ?? date} required />
          </label>
          {allDay ? (
            <label className="stack" style={{ gap: 4 }}>
              <span>Through</span>
              <input className="field" type="date" name="endDate" defaultValue={event?.endDate ?? event?.date ?? date} />
            </label>
          ) : (
            <>
              <label className="stack" style={{ gap: 4 }}>
                <span>Starts</span>
                <input className="field" type="time" name="start" defaultValue={event?.start || "09:00"} />
              </label>
              <label className="stack" style={{ gap: 4 }}>
                <span>Ends</span>
                <input className="field" type="time" name="end" defaultValue={event?.end || ""} />
              </label>
            </>
          )}
        </div>

        <label className="stack" style={{ gap: 4 }}>
          <span>Where <span className="muted small">(optional)</span></span>
          <input className="field" name="location" defaultValue={event?.location} maxLength={300} />
        </label>
        <label className="stack" style={{ gap: 4 }}>
          <span>Notes <span className="muted small">(optional)</span></span>
          <textarea className="field" name="notes" defaultValue={event?.notes} maxLength={4000} />
        </label>

        {event?.recurring && <p className="muted small">This repeats. Changes here only affect this one.</p>}
        {state?.error && <p className="banner quiet">{state.error}</p>}
        <div className="row" style={{ flexWrap: "wrap" }}>
          <Submit pendingText="Saving…">{event ? "Save" : "Add to calendar"}</Submit>
          <a className="btn" href={back}>
            Cancel
          </a>
        </div>
      </form>

      {event && (
        <form action={deleteEvent.bind(null, event.key, back)} className="row" style={{ marginTop: 8 }}>
          {sure ? (
            <>
              <span className="muted">{event.recurring ? "Remove just this one from Google Calendar?" : "Remove it from Google Calendar for both of you?"}</span>
              <Submit className="btn" pendingText="Removing…">Yes, remove</Submit>
              <button type="button" className="link" onClick={() => setSure(false)}>
                Keep it
              </button>
            </>
          ) : (
            <button type="button" className="link" onClick={() => setSure(true)}>
              Remove this event
            </button>
          )}
        </form>
      )}
    </>
  );
}

export function CalendarToggle({ id, shown, name, color }: { id: string; shown: boolean; name: string; color: string }) {
  const [on, setOn] = useState(shown);
  return (
    <label className="row cal-toggle">
      <input
        type="checkbox"
        checked={on}
        onChange={async (e) => {
          setOn(e.target.checked);
          await setCalendarShown(id, e.target.checked);
        }}
      />
      <i style={{ background: /^#[0-9a-f]{3,8}$/i.test(color) ? color : "var(--accent)" }} />
      <span>{name}</span>
    </label>
  );
}

export function WeatherPlace({ place }: { place: string }) {
  const [state, action] = useActionState<PlaceState, FormData>(saveWeatherPlace, null);
  return (
    <form action={action} className="stack" style={{ gap: 8 }}>
      <div className="row" style={{ gap: 8 }}>
        <input className="field" name="place" defaultValue={place} placeholder="Town, ST" aria-label="Town for the weather" style={{ flex: 1 }} />
        <Submit pendingText="Looking…">Save</Submit>
      </div>
      {state?.ok && <p className="muted small">{state.ok}</p>}
      {state?.error && <p className="muted small">{state.error}</p>}
    </form>
  );
}
