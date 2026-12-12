import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronIcon } from "@/components/icons";
import { PetPhoto } from "@/components/pets";
import { Back, Shell } from "@/components/shell";
import { SignMedia } from "@/components/signs";
import { loadMe, loadPets } from "@/lib/home";
import { loadSigns, originLabel, signMedia, statusLabel, type Sign } from "@/lib/signs";

export const metadata = { title: "Signs · CoHab" };

export default async function SignsPage({ searchParams }: { searchParams: Promise<{ who?: string }> }) {
  const { who: whoParam } = await searchParams;
  const { user, home } = await loadMe();
  if (!user || !home) redirect("/");
  const [{ pets }, signs] = await Promise.all([loadPets(home.id), loadSigns(home.id)]);
  // Pets that have signs get a tab; "Us" is the ASL the people are learning.
  const withSigns = pets.filter((p) => signs.some((s) => s.pet_id === p.id));
  const who = whoParam ?? withSigns[0]?.id ?? "ours";
  const pet = pets.find((p) => p.id === who) ?? null;
  const mine = signs.filter((s) => (who === "all" ? true : who === "ours" ? !s.pet_id : s.pet_id === who));
  const cues = mine.filter((s) => s.kind === "cue");
  const list = mine.filter((s) => s.kind === "sign");
  const urls = await signMedia(mine);
  const forName = pet ? pet.name : who === "ours" ? "us" : "everyone";

  const row = (s: Sign) => (
    <Link key={s.id} href={`/sign/${s.id}`} className="card line row" style={{ gap: 12, textDecoration: "none", color: "inherit", padding: 10 }}>
      <SignMedia url={s.media_path ? (urls[s.media_path] ?? null) : null} kind={s.media_kind} size={64} />
      <span className="stack" style={{ gap: 2, minWidth: 0 }}>
        <strong style={{ fontWeight: 600 }}>{s.meaning}</strong>
        <span className="small muted">{[s.asl_word ? `ASL ${s.asl_word}` : originLabel(s.origin), who === "all" && s.pet_id ? pets.find((p) => p.id === s.pet_id)?.name : ""].filter(Boolean).join(" · ")}</span>
        {s.pet_id && s.status && <span className="small muted">{statusLabel(s.status)}</span>}
      </span>
      <span style={{ marginLeft: "auto" }}>
        <ChevronIcon />
      </span>
    </Link>
  );

  return (
    <Shell active="pets" wide>
      <Back href={pet ? `/pet/${pet.id}` : "/pets"} label={pet ? pet.name : "Pets"} />
      <div className="row between wrap">
        <h1>Signs</h1>
        <div className="row" style={{ gap: 8 }}>
          {mine.length > 0 && (
            <Link href={`/signs/practice?who=${who}`} className="btn outline small">
              Practice
            </Link>
          )}
          <Link href={`/signs/new?who=${who === "all" ? "ours" : who}`} className="btn primary small">
            Add a sign
          </Link>
        </div>
      </div>
      <nav className="chips" aria-label="Whose signs">
        {withSigns.map((p) => (
          <Link key={p.id} href={`/signs?who=${p.id}`} className="chip" aria-current={who === p.id ? "page" : undefined}>
            {p.name}
          </Link>
        ))}
        <Link href="/signs?who=ours" className="chip" aria-current={who === "ours" ? "page" : undefined}>
          Us
        </Link>
        <Link href="/signs?who=all" className="chip" aria-current={who === "all" ? "page" : undefined}>
          All
        </Link>
      </nav>

      {pet && (
        <div className="row" style={{ gap: 12 }}>
          <PetPhoto pet={pet} size={44} />
          <span className="small muted">
            {list.length} {list.length === 1 ? "sign" : "signs"} {pet.name} knows or is learning. Keep them the same between you, so he always sees one sign for one thing.
          </span>
        </div>
      )}
      {who === "ours" && !mine.length && <p className="muted">ASL you&rsquo;re learning for yourselves goes here. Add a sign, then practice a few at a time.</p>}

      {pet && (
        <section className="stack">
          <span className="sec">Getting his attention</span>
          {cues.length ? cues.map(row) : (
            <Link href={`/signs/new?who=${who}&kind=cue`} className="card line small muted" style={{ textDecoration: "none" }}>
              How do you get {pet.name}&rsquo;s attention, or wake him gently? A stomp, a light flash, a touch on the shoulder. Add it so a sitter knows.
            </Link>
          )}
        </section>
      )}
      {list.length > 0 && (
        <section className="stack">
          {pet && <span className="sec">Signs</span>}
          <div className="grid2">{list.map(row)}</div>
        </section>
      )}
      {!mine.length && who !== "ours" && <p className="muted">No signs for {forName} yet.</p>}
    </Shell>
  );
}
