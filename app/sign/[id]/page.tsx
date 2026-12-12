import { notFound, redirect } from "next/navigation";
import { removeSign, setSignStatus, updateSign } from "../../sign-actions";
import { Submit } from "@/components/client";
import { SignForm } from "@/components/sign-form";
import { Back, Shell } from "@/components/shell";
import { SignMedia } from "@/components/signs";
import { loadMe, loadPets } from "@/lib/home";
import { STATUSES, loadSigns, lookups, originLabel, signMedia } from "@/lib/signs";

export const metadata = { title: "Sign · CoHab" };

export default async function SignPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; added?: string }> }) {
  const { id } = await params;
  const { saved, added } = await searchParams;
  const { user, home } = await loadMe();
  if (!user || !home) redirect("/");
  const [{ pets }, signs] = await Promise.all([loadPets(home.id), loadSigns(home.id)]);
  const sign = signs.find((s) => s.id === id);
  if (!sign) notFound();
  const urls = await signMedia([sign]);
  const url = sign.media_path ? (urls[sign.media_path] ?? null) : null;
  const pet = pets.find((p) => p.id === sign.pet_id) ?? null;
  const who = sign.pet_id ?? "ours";
  const refs = lookups(sign.asl_word || (sign.origin === "asl" || sign.origin === "adapted" ? sign.meaning : ""));

  return (
    <Shell active="pets">
      <Back href={`/signs?who=${who}`} label={pet ? `${pet.name}'s signs` : "Signs"} />
      {(saved || added) && <p className="small muted">{added ? "Added." : "Saved."}</p>}
      <div className="stack" style={{ gap: 4 }}>
        <h1>{sign.meaning}</h1>
        <span className="muted">
          {[sign.kind === "cue" ? "Getting attention" : originLabel(sign.origin), sign.asl_word ? `ASL ${sign.asl_word}` : "", pet ? `for ${pet.name}` : "ours"].filter(Boolean).join(" · ")}
        </span>
      </div>

      <SignMedia url={url} kind={sign.media_kind} />
      {!url && <span className="small muted">No clip yet. A few seconds of one of you doing it is the clearest way to show it. Add one under Edit.</span>}
      {sign.how && <p>{sign.how}</p>}

      {pet && sign.kind === "sign" && (
        <section className="card stack">
          <h2>How well {pet.name} knows it</h2>
          <div className="chips">
            {STATUSES.map((s) => (
              <form key={s.id} action={setSignStatus.bind(null, sign.id, sign.status === s.id ? null : s.id)}>
                <button className="chip" aria-pressed={sign.status === s.id}>
                  {s.label}
                </button>
              </form>
            ))}
          </div>
          <span className="small muted">&ldquo;At home&rdquo; and &ldquo;anywhere&rdquo; are different on purpose: a sign he knows in the kitchen may not hold at the park yet.</span>
        </section>
      )}

      {(refs.length > 0 || sign.ref_url) && (
        <section className="stack" style={{ gap: 6 }}>
          <span className="sec">See the ASL sign</span>
          <div className="row wrap" style={{ gap: 8 }}>
            {sign.ref_url && (
              <a href={sign.ref_url} target="_blank" rel="noreferrer" className="btn outline small">
                Saved reference
              </a>
            )}
            {refs.map((r) => (
              <a key={r.label} href={r.url} target="_blank" rel="noreferrer" className="btn small">
                {r.label}
              </a>
            ))}
          </div>
          {sign.origin === "adapted" && <span className="small muted">These show the full ASL sign. Yours is changed a little, as described above.</span>}
        </section>
      )}

      <details className="card">
        <summary>
          <h2>Edit</h2>
        </summary>
        <div style={{ marginTop: 10 }}>
          <SignForm action={updateSign.bind(null, sign.id)} homeId={home.id} pets={pets} sign={sign} who={who} mediaUrl={url} submit="Save" />
        </div>
      </details>
      <details>
        <summary className="link small muted">Remove this sign</summary>
        <form action={removeSign.bind(null, sign.id)} style={{ marginTop: 8 }}>
          <Submit className="btn small outline" pendingText="Removing…">
            Yes, remove {sign.meaning}
          </Submit>
        </form>
      </details>
    </Shell>
  );
}
