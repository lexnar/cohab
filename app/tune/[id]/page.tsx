import { notFound, redirect } from "next/navigation";
import { addComment, propose, toggleTalk, unsettle } from "../../actions";
import { Submit } from "@/components/client";
import { Back, Shell } from "@/components/shell";
import { loadHouse, loadMe, nameOf } from "@/lib/home";
import { createClient } from "@/lib/supabase/server";
import { lastDoneLabel } from "@/lib/time";
import { LEVELS } from "@/lib/value";

export const metadata = { title: "Talk it over · CoHab" };

const COLORS: Record<string, string> = { teal: "#1f7a72", purple: "#4b3d8f", rust: "#a5492c", blue: "#2e5c8a", charcoal: "#2b2b2b" };
const levelName = (l: number) => {
  if (Number.isInteger(l)) return LEVELS[l - 1]?.name ?? "";
  return `Between ${LEVELS[Math.floor(l) - 1]?.name} and ${LEVELS[Math.ceil(l) - 1]?.name}`;
};
const half = (n: number) => Math.round(n * 2) / 2;

// Settling a chore you see differently, together or one at a time, no rush.
export default async function SettlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const house = await loadHouse(home.id, user.id, members.length);
  const c = house.chores.find((x) => x.id === id);
  if (!c) notFound();
  const supabase = await createClient();
  const [{ data: ratings }, { data: props }, { data: comments }] = await Promise.all([
    supabase.from("ratings").select("user_id, level, reason").eq("chore_id", id),
    supabase.from("proposals").select("user_id, level").eq("chore_id", id),
    supabase.from("chore_comments").select("id, user_id, body, created_at").eq("chore_id", id).order("created_at"),
  ]);
  const everyone = (ratings ?? []).length >= members.length;
  const middle = everyone ? half((ratings ?? []).reduce((a, r) => a + r.level, 0) / (ratings ?? []).length) : null;
  const mine = ratings?.find((r) => r.user_id === user.id);
  const myProp = props?.find((p) => p.user_id === user.id);

  return (
    <Shell active="tune">
      <Back href="/tune" label="Tune" />
      <div className="stack" style={{ gap: 4 }}>
        <h1>{c.name}</h1>
        <p className="muted">
          {c.settled ? `Settled together: ${levelName(Number(c.settled_level))}.` : everyone ? "You see this one pretty differently. That's useful to know." : "Waiting for everyone to rate it."}
        </p>
      </div>

      {everyone &&
        members.map((m) => {
          const r = ratings?.find((x) => x.user_id === m.id);
          const p = props?.find((x) => x.user_id === m.id);
          return (
            <div key={m.id} className="card" style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
              <span className="av" style={{ background: COLORS[m.color] ?? COLORS.teal }}>
                {(m.display_name || "?").slice(0, 1).toUpperCase()}
              </span>
              <div className="stack" style={{ gap: 6 }}>
                <strong style={{ fontWeight: 600 }}>
                  {m.id === user.id ? "You" : m.display_name || "Someone"} · {r ? LEVELS[r.level - 1].name : "not rated"}
                </strong>
                {r && (
                  <span className="bars" aria-hidden>
                    {[1, 2, 3, 4].map((i) => (
                      <i key={i} className={i <= r.level ? "f" : ""} style={{ width: 22, height: 10 }} />
                    ))}
                  </span>
                )}
                {r?.reason && <span>&ldquo;{r.reason}&rdquo;</span>}
                {p && Number(p.level) !== r?.level && <span className="muted small">Would settle on: {levelName(Number(p.level))}</span>}
              </div>
            </div>
          );
        })}

      {(comments ?? []).length > 0 && (
        <div className="card">
          {(comments ?? []).map((cm) => (
            <p key={cm.id}>
              <strong style={{ fontWeight: 600 }}>{nameOf(members, cm.user_id, user.id) === "you" ? "You" : nameOf(members, cm.user_id)}:</strong> {cm.body}{" "}
              <span className="muted small">{lastDoneLabel(cm.created_at)}</span>
            </p>
          ))}
        </div>
      )}

      {everyone && (
        <form action={addComment.bind(null, id)} className="form">
          <label className="label" htmlFor="say">
            Say something back (optional)
          </label>
          <div className="row">
            <input id="say" name="body" className="field" maxLength={500} placeholder="e.g. Want me to take this one?" />
            <Submit className="btn">Send</Submit>
          </div>
        </form>
      )}

      {everyone && !c.settled && middle != null && (
        <div className="stack">
          <form action={propose.bind(null, id, middle)}>
            <button type="submit" className="btn primary block" aria-pressed={Number(myProp?.level) === middle}>
              Meet in the middle ({levelName(middle)})
            </button>
          </form>
          <div className="grid2">
            {members
              .filter((m) => m.id !== user.id)
              .map((m) => {
                const r = ratings?.find((x) => x.user_id === m.id);
                return r ? (
                  <form key={m.id} action={propose.bind(null, id, r.level)}>
                    <button type="submit" className="btn block">
                      Go with {m.display_name || "theirs"}&apos;s
                    </button>
                  </form>
                ) : null;
              })}
            <form action={toggleTalk.bind(null, id, !c.talk_in_person)}>
              <button type="submit" className="btn block" aria-pressed={c.talk_in_person}>
                {c.talk_in_person ? "Saved for in person" : "Talk in person"}
              </button>
            </form>
          </div>
          {mine && myProp && Number(myProp.level) !== mine.level && (
            <form action={propose.bind(null, id, mine.level)}>
              <button type="submit" className="link">
                Go back to my own rating
              </button>
            </form>
          )}
          <p className="muted small center">No rush. It&apos;s settled once you all pick the same thing. Until then it counts as the middle.</p>
        </div>
      )}

      {c.settled && (
        <form action={unsettle.bind(null, id)}>
          <button type="submit" className="link">
            Reopen this one
          </button>
        </form>
      )}
    </Shell>
  );
}
