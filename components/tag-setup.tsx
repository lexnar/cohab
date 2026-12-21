"use client";

import { useState } from "react";
import { setupTag } from "@/app/tag-actions";
import { Submit } from "./client";
import { choreName } from "@/lib/vocab";

export type Thing = { key: string; label: string; group: string; room?: string };
type ChoreOpt = { id: string; name: string; tank: string; pet: string; room: string; last: string };

// Pick what you do, then what it's done to. The name writes itself, and anything you already
// log for that thing is offered first, so the same chore doesn't get made twice.
export function TagSetup({ tagId, verbs, things, chores }: { tagId: string; verbs: string[]; things: Thing[]; chores: ChoreOpt[] }) {
  const [verb, setVerb] = useState("");
  const [ownVerb, setOwnVerb] = useState("");
  const [thing, setThing] = useState<Thing | null>(null);
  const [ownThing, setOwnThing] = useState("");
  const [showAllVerbs, setShowAllVerbs] = useState(false);
  const [pickExisting, setPickExisting] = useState("");
  const [group, setGroup] = useState("");

  const v = (ownVerb || verb).trim();
  const t = thing?.label ?? ownThing.trim();
  const name = v ? choreName(v, t) : "";

  // Chores already logged for the picked thing (or matching the name being built).
  const [kind, kid] = (thing?.key ?? ":").split(":");
  const related =
    !thing && !t
      ? []
      : chores.filter(
          (c) =>
            (kind === "tank" && c.tank === kid) ||
            (kind === "pet" && c.pet === kid) ||
            ((kind === "room" || kind === "item") && Boolean(thing?.room) && c.room === thing?.room) ||
            (Boolean(t) && c.name.toLowerCase().includes(t.toLowerCase())),
        );
  const exact = chores.find((c) => c.name.toLowerCase() === name.toLowerCase());
  const groups = [...new Set(things.map((x) => x.group))];
  const shownVerbs = showAllVerbs ? verbs : verbs.slice(0, 12);

  return (
    <form action={setupTag.bind(null, tagId)} className="stack" style={{ gap: 16 }}>
      <section className="card stack" style={{ gap: 10 }}>
        <h2 style={{ margin: 0 }}>1. What do you do here?</h2>
        <div className="chips wrap" role="group" aria-label="What you do">
          {shownVerbs.map((x) => (
            <button key={x} type="button" className="chip" aria-pressed={verb === x && !ownVerb} onClick={() => { setVerb(x); setOwnVerb(""); setPickExisting(""); }}>
              {x}
            </button>
          ))}
          {!showAllVerbs && verbs.length > 12 && (
            <button type="button" className="chip" onClick={() => setShowAllVerbs(true)}>
              More…
            </button>
          )}
        </div>
        <input className="field" placeholder="Or in your own words" value={ownVerb} maxLength={40} onChange={(e) => { setOwnVerb(e.target.value); setPickExisting(""); }} aria-label="What you do, in your own words" />
      </section>

      <section className="card stack" style={{ gap: 10 }}>
        <h2 style={{ margin: 0 }}>2. To what?</h2>
        <div className="chips wrap" role="group" aria-label="Kind of thing">
          {groups.map((g) => (
            <button key={g} type="button" className="chip" aria-pressed={group === g} onClick={() => setGroup(group === g ? "" : g)}>
              {g}
            </button>
          ))}
        </div>
        {group && (
          <div className="chips wrap" role="group" aria-label={group} style={{ paddingTop: 4, borderTop: "1px solid var(--line)" }}>
            {things
              .filter((x) => x.group === group)
              .map((x) => (
                <button key={x.key} type="button" className="chip" aria-pressed={thing?.key === x.key} onClick={() => { setThing(thing?.key === x.key ? null : x); setOwnThing(""); setPickExisting(""); }}>
                  {x.label}
                </button>
              ))}
          </div>
        )}
        {thing && !group && <span className="small">Picked: <strong>{thing.label}</strong></span>}
        <input className="field" placeholder="Or name it (e.g. Work tank)" value={ownThing} maxLength={40} onChange={(e) => { setOwnThing(e.target.value); setThing(null); setPickExisting(""); }} aria-label="What it's done to, in your own words" />
        <span className="small muted">Optional. Leave it empty if the first pick says it all.</span>
      </section>

      {related.length > 0 && (
        <section className="card stack" style={{ gap: 8 }}>
          <h2 style={{ margin: 0 }}>Already logged for {t || "this"}</h2>
          <div className="chips wrap">
            {related.slice(0, 10).map((c) => (
              <button key={c.id} type="button" className="chip" aria-pressed={pickExisting === c.id} onClick={() => setPickExisting(pickExisting === c.id ? "" : c.id)}>
                {c.name}
              </button>
            ))}
          </div>
          <span className="small muted">Pick one to point this tag at it instead of making a new one.</span>
        </section>
      )}

      <input type="hidden" name="verb" value={v} />
      <input type="hidden" name="thing" value={thing?.key ?? ""} />
      <input type="hidden" name="thing_label" value={t} />
      <input type="hidden" name="thing_room" value={thing?.room ?? ""} />
      <input type="hidden" name="chore" value={pickExisting || exact?.id || ""} />

      <section className="card stack" style={{ gap: 10 }}>
        <span>
          {pickExisting ? (
            <>A tap will log <strong>{chores.find((c) => c.id === pickExisting)?.name}</strong>.</>
          ) : name ? (
            <>A tap will log <strong>{name}</strong>{exact ? " (already tracked)" : ""}.</>
          ) : (
            <span className="muted">Pick what you do to see the name.</span>
          )}
        </span>
        {!pickExisting && !exact && name && (
          <label className="row small">
            <input type="checkbox" name="mustdo" /> It&rsquo;s a must-do (pets, meds)
          </label>
        )}
        <div className="row wrap" style={{ gap: 8 }}>
          <Submit name="now" value="1" disabled={!name && !pickExisting} pendingText="Saving…">
            Save and log it now
          </Submit>
          <Submit className="btn" disabled={!name && !pickExisting} pendingText="Saving…">
            Just save
          </Submit>
        </div>
      </section>
    </form>
  );
}
