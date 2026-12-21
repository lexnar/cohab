import Link from "next/link";
import { redirect } from "next/navigation";
import { undoCompletion } from "../actions";
import { CheckIcon, MailIcon } from "@/components/icons";
import { Shell } from "@/components/shell";
import { aboutChores, loadHouse, loadMe, loadNotesFor, nameOf } from "@/lib/home";
import { safeNext } from "@/lib/safe";
import { Submit } from "@/components/client";

export const metadata = { title: "Done · CoHab" };

// Right after a chore: a calm "done", whether it opened something, and an easy way to
// leave the other person a note. Undo is right there in case of a mis-tap.
export default async function DonePage({ searchParams }: { searchParams: Promise<{ c?: string; d?: string; o?: string; back?: string; tap?: string; already?: string }> }) {
  const sp = await searchParams;
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const back = safeNext(sp.back);
  const [house, notes] = await Promise.all([loadHouse(home.id, user.id, members.length), loadNotesFor(home.id, user.id)]);
  const c = house.chores.find((x) => x.id === sp.c);
  const opened = Number(sp.o ?? 0) > 0;
  const others = members.filter((m) => m.id !== user.id);
  const pendingFrom = notes.next ? notes.pending.find((n) => n.id === notes.next?.id) : null;

  return (
    <Shell active={null}>
      <div className="banner ok" style={{ marginTop: 8 }}>
        <span style={{ flex: "none", width: 40, height: 40, borderRadius: "50%", background: "var(--ok)", color: "#fff", display: "grid", placeItems: "center" }}>
          <CheckIcon />
        </span>
        <span>
          <strong style={{ display: "block", fontSize: "1.1em" }}>{c ? `${c.name}: ${sp.already ? "already done" : "done"}` : "Done"}</strong>
          <span className="small">
            {sp.already
              ? `Already logged${c?.lastByName ? ` by ${c.lastByName}` : ""}${c?.twice ? " for this part of the day" : ""}, so nothing new was added.`
              : sp.tap
                ? "Logged with a tap. Thank you."
                : "That helps. Thank you."}
          </span>
        </span>
      </div>

      {opened && (
        <Link href="/notes" className="banner warm">
          <MailIcon />
          <strong style={{ fontWeight: 600 }}>Something just opened in your notes</strong>
        </Link>
      )}
      {!opened && pendingFrom && notes.next && (
        <div className="locked">
          <MailIcon />
          <span>
            {nameOf(members, pendingFrom.from_id)}&apos;s note: {aboutChores(notes.next.remaining)} to open
          </span>
        </div>
      )}

      {others.length > 0 && (
        <div className="card">
          <h2>Leave one for {others.length === 1 ? others[0].display_name || "them" : "someone"}?</h2>
          <p className="muted">Optional. A few words, a doodle or a photo.</p>
          <Link href="/notes/new" className="btn primary">
            Write or draw a note
          </Link>
        </div>
      )}

      <div className="grid2" style={{ marginTop: "auto" }}>
        {sp.d && !sp.already ? (
          <form action={undoCompletion.bind(null, sp.d, back)}>
            <Submit className="btn block">
              Undo
            </Submit>
          </form>
        ) : (
          <span />
        )}
        <Link href={back} className="btn primary">
          Back
        </Link>
      </div>
    </Shell>
  );
}
