import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { archiveChore, undoCompletion, updateChore } from "../../actions";
import { CopyButton, Submit } from "@/components/client";
import { WriteTagButton } from "@/components/nfc-write";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { everyWords, fmtMinutes, learn, SIZE_WORD, type Entry } from "@/lib/insights";
import { applyLearnedEvery, applyLearnedSize } from "../../timing-actions";
import { mergeChore } from "../../tag-actions";
import { setChoreTimer } from "../../countdown-actions";
import { Back, Shell } from "@/components/shell";
import { loadHouse, loadMe, nameOf, roomLabel } from "@/lib/home";
import { INTERVALS } from "@/lib/template";
import { lastDoneLabel } from "@/lib/time";
import { SIZE_NAMES } from "@/lib/value";

export const metadata = { title: "Chore · CoHab" };

export default async function ChorePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; merged?: string }> }) {
  const { id } = await params;
  const { saved, merged } = await searchParams;
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const house = await loadHouse(home.id, user.id, members.length);
  const c = house.chores.find((x) => x.id === id);
  if (!c) notFound();
  const history = house.completions.filter((x) => x.chore_id === id).slice(0, 25);
  const room = house.rooms.find((r) => r.id === c.room_id);
  const rated = c.kind === "obligation" || c.myRating != null;
  const db = await createClient();
  const { data: logRows, error: logErr } = await db.from("completions").select("done_at, minutes").eq("chore_id", c.id).order("done_at", { ascending: false }).limit(300);
  const know = !logErr && logRows ? learn(logRows as Entry[], c.every_days, c.level) : null;
  const { data: tset, error: tErr } = await db.from("chores").select("timer_minutes, timer_label, then_chore_id").eq("id", c.id).maybeSingle();
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? "cohabapp.vercel.app"}`;

  return (
    <Shell active="house">
      <Back href={room ? `/room/${room.id}` : "/house"} label={room ? roomLabel(room) : "House"} />
      <h1>{c.name}</h1>
      {saved && <p className="banner ok">Saved.</p>}
      {merged && <p className="banner ok">Merged. Everything is together here now.</p>}

      {know && (
        <section className="card stack">
          <h2>What we&rsquo;ve learned</h2>
          {know.timed === 0 && know.count < 3 ? (
            <p className="muted">Nothing yet. Each time you log this, pick roughly how long it took or run a timer, and this fills in on its own.</p>
          ) : (
            <ul className="learned">
              {know.typical != null && (
                <li>
                  <strong>Takes about {fmtMinutes(know.typical)}</strong>
                  <span className="muted small">
                    {know.timed === 1 ? "timed once so far" : `from ${know.timed} times`}
                    {know.lastTook != null && know.timed > 1 ? ` · last time ${fmtMinutes(know.lastTook)}` : ""}
                  </span>
                </li>
              )}
              {know.regular != null && (
                <li>
                  <strong>Kept up: about {fmtMinutes(know.regular)}</strong>
                  <span className="muted small">when it&rsquo;s been under {know.aWhileAfter} days</span>
                </li>
              )}
              {know.aWhile != null && (
                <li>
                  <strong>After a while: about {fmtMinutes(know.aWhile)}</strong>
                  <span className="muted small">when it&rsquo;s been {know.aWhileAfter}+ days</span>
                </li>
              )}
              {know.rhythm != null && (
                <li>
                  <strong>Happens about {everyWords(know.rhythm < 1.5 ? 1 : Math.round(know.rhythm))}</strong>
                  <span className="muted small">from {know.count} times logged</span>
                </li>
              )}
              {know.timed > 0 && know.regular == null && know.aWhile == null && <li className="muted small">A few more timed entries and this will show how much longer it takes when it&rsquo;s been a while.</li>}
            </ul>
          )}
          {know.suggestSize != null && (
            <form action={applyLearnedSize.bind(null, c.id, know.suggestSize)} className="row wrap" style={{ gap: 8 }}>
              <span className="small">It&rsquo;s set as {SIZE_WORD[c.level]}, but it usually takes {fmtMinutes(know.typical!)}.</span>
              <Submit className="btn small outline">Make it {SIZE_WORD[know.suggestSize]}</Submit>
            </form>
          )}
          {know.suggestEvery != null && (
            <form action={applyLearnedEvery.bind(null, c.id, know.suggestEvery)} className="row wrap" style={{ gap: 8 }}>
              <span className="small">{c.every_days ? `It's set to ${everyWords(c.every_days)}, but it happens about ${everyWords(know.suggestEvery)}.` : `It happens about ${everyWords(know.suggestEvery)}.`}</span>
              <Submit className="btn small outline">{c.every_days ? "Use that" : "Remind us on that rhythm"}</Submit>
            </form>
          )}
        </section>
      )}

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

      {!tErr && (
        <details className="card" open={Boolean(tset?.timer_minutes)}>
          <summary>
            <h2>Countdown{tset?.timer_minutes ? `: ${tset.timer_minutes} min` : ""}</h2>
          </summary>
          <form action={setChoreTimer.bind(null, c.id)} className="stack" style={{ gap: 10, marginTop: 10 }}>
            <span className="small muted">For things that run on their own, like the washer. Logging this starts a countdown both of you can see; when it runs out, you both get a nudge with the next step.</span>
            <label className="stack" style={{ gap: 4 }}>
              <span>How many minutes</span>
              <input className="field" type="number" name="minutes" min={1} max={600} defaultValue={tset?.timer_minutes ?? ""} placeholder="e.g. 55 (leave empty for no countdown)" />
            </label>
            <label className="stack" style={{ gap: 4 }}>
              <span>Call it</span>
              <input className="field" name="label" maxLength={40} defaultValue={tset?.timer_label ?? ""} placeholder="Washer" />
            </label>
            <label className="stack" style={{ gap: 4 }}>
              <span>What comes next</span>
              <select className="field" name="then" defaultValue={tset?.then_chore_id ?? ""}>
                <option value="">Nothing</option>
                {house.chores
                  .filter((x) => x.id !== c.id)
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
              </select>
            </label>
            <Submit className="btn" pendingText="Saving…">Save countdown</Submit>
          </form>
        </details>
      )}

      <details className="card">
        <summary>
          <h2>NFC tag for this chore</h2>
        </summary>
        <div className="stack" style={{ gap: 6, marginTop: 10 }}>
          <span className="small muted">On your phone in Chrome, tap Write to a tag and hold a sticker to the back of the phone. (Or copy the address into NFC Tools.) Tapping the tag logs this chore, with Undo right after. Good for places that aren&rsquo;t on the floor plan. Or set one up in place from <Link className="link" href="/tags">Tags</Link>.</span>
          <div className="row wrap">
            <code style={{ fontSize: 13, overflowWrap: "anywhere" }}>{`${origin}/tap/${c.id}`}</code>
            <CopyButton text={`${origin}/tap/${c.id}`} label="Copy" />
            <WriteTagButton url={`${origin}/tap/${c.id}`} />
          </div>
        </div>
      </details>

      <details className="card">
        <summary>
          <h2>Same as another chore?</h2>
        </summary>
        <form action={mergeChore.bind(null, c.id)} className="stack" style={{ gap: 8, marginTop: 10 }}>
          <span className="small muted">Merge this into the other one. All the history, timing and tags move over, then this one goes away.</span>
          <select name="into" className="field" aria-label="Merge into" defaultValue="">
            <option value="" disabled>
              Pick the one to keep
            </option>
            {house.chores
              .filter((x) => x.id !== c.id)
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
          </select>
          <Submit className="btn" pendingText="Merging…">Merge</Submit>
        </form>
      </details>

      <form action={archiveChore.bind(null, c.id)}>
        <Submit className="link">
          Remove this chore
        </Submit>
      </form>
    </Shell>
  );
}
