import Link from "next/link";
import { redirect } from "next/navigation";
import { openNote, unsendNote } from "../actions";
import { LockIcon, MailIcon, PenIcon } from "@/components/icons";
import { Shell } from "@/components/shell";
import { aboutChores, loadMe, loadNotesFor, nameOf, signedImage } from "@/lib/home";
import { lastDoneLabel } from "@/lib/time";
import { Submit } from "@/components/client";

export const metadata = { title: "Notes · CoHab" };

type Note = Awaited<ReturnType<typeof loadNotesFor>>["all"][number];

async function NoteBody({ n }: { n: Note }) {
  const url = await signedImage(n.image_path);
  if (n.kind === "coupon") {
    return (
      <div className="card" style={{ border: "3px dashed var(--accent)", alignItems: "center", textAlign: "center" }}>
        <span className="sec">Coupon</span>
        <span style={{ fontSize: "1.4em", fontWeight: 700 }}>{n.body}</span>
        <span className="muted small">Good whenever you want it</span>
      </div>
    );
  }
  return (
    <div className="paper">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt={n.kind === "drawing" ? "A drawing" : "A photo"} />}
      {n.body && <div style={{ marginTop: url ? 10 : 0 }}>{n.body}</div>}
    </div>
  );
}

export default async function NotesPage({ searchParams }: { searchParams: Promise<{ tab?: string; sent?: string; open?: string }> }) {
  const sp = await searchParams;
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const notes = await loadNotesFor(home.id, user.id);
  const tab = sp.tab === "sent" ? "sent" : "received";
  const ready = notes.pending.filter((n) => notes.ready.includes(n.id) || n.cost === 0);
  const locked = notes.pending.filter((n) => !ready.includes(n));
  const opened = notes.received.filter((n) => n.opened_at);
  const progress = notes.next ? Math.round(((notes.next.cost - notes.next.remaining) / Math.max(1, notes.next.cost)) * 100) : 0;

  return (
    <Shell active="notes">
      <div className="row between">
        <h1>Notes</h1>
        <Link href="/notes/new" className="btn primary small">
          <PenIcon />
          Write
        </Link>
      </div>
      <nav className="chips" aria-label="Notes">
        <Link href="/notes" className="chip" aria-current={tab === "received" ? "page" : undefined}>
          For you
        </Link>
        <Link href="/notes?tab=sent" className="chip" aria-current={tab === "sent" ? "page" : undefined}>
          Sent
        </Link>
      </nav>
      {sp.sent && <p className="banner ok">Sent. It&apos;ll be waiting for them.</p>}

      {tab === "received" ? (
        <>
          {ready.map((n) => (
            <form key={n.id} action={openNote.bind(null, n.id)} className="banner warm" style={{ justifyContent: "space-between" }}>
              <span className="row">
                <MailIcon />
                <strong style={{ fontWeight: 600 }}>{nameOf(members, n.from_id)} left you something</strong>
              </span>
              <Submit className="btn small primary">
                Open it
              </Submit>
            </form>
          ))}
          {locked.length > 0 && notes.next && (
            <div className="locked" style={{ flexDirection: "column", alignItems: "stretch" }}>
              <span className="row">
                <LockIcon />
                <span>
                  <strong style={{ fontWeight: 600, display: "block" }}>{locked.length === 1 ? "One more waiting" : `${locked.length} more waiting`}</strong>
                  <span className="small">The next one opens after {aboutChores(notes.next.remaining)}</span>
                </span>
              </span>
              <span className="meter" aria-hidden>
                <span style={{ width: `${progress}%` }} />
              </span>
              <Link href="/house" className="link" style={{ alignSelf: "flex-start", color: "inherit" }}>
                Find one to do
              </Link>
            </div>
          )}
          {opened.length ? (
            opened.map((n) => (
              <div key={n.id} className="stack" style={{ gap: 6 }} id={n.id}>
                <span className="muted small">
                  From {nameOf(members, n.from_id)} · {lastDoneLabel(n.created_at)}
                  {sp.open === n.id ? " · just opened" : ""}
                </span>
                <NoteBody n={n} />
              </div>
            ))
          ) : (
            !ready.length && !locked.length && <p className="muted">Nothing here yet. When someone leaves you a note, it shows up here.</p>
          )}
        </>
      ) : notes.sent.length ? (
        notes.sent.map((n) => (
          <div key={n.id} className="stack" style={{ gap: 6 }}>
            <span className="row between">
              <span className="muted small">
                To {nameOf(members, n.to_id)} · {lastDoneLabel(n.created_at)} · {n.opened_at ? `opened ${lastDoneLabel(n.opened_at)}` : "waiting to be opened"}
              </span>
              {!n.opened_at && (
                <form action={unsendNote.bind(null, n.id)}>
                  <Submit className="link small">
                    Unsend
                  </Submit>
                </form>
              )}
            </span>
            <NoteBody n={n} />
          </div>
        ))
      ) : (
        <p className="muted">You haven&apos;t sent anything yet.</p>
      )}
    </Shell>
  );
}
