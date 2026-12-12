import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronIcon } from "@/components/icons";
import { PetPhoto, ageText } from "@/components/pets";
import { Shell } from "@/components/shell";
import { loadHouse, loadMe, loadPets } from "@/lib/home";
import { lastDoneLabel } from "@/lib/time";

export const metadata = { title: "Pets · CoHab" };

export default async function PetsPage() {
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const [house, { pets, tanks }] = await Promise.all([loadHouse(home.id, user.id, members.length), loadPets(home.id)]);
  const waitingFor = (petId: string) => house.chores.filter((c) => c.pet_id === petId && c.kind === "obligation" && c.due).length;
  const cats = pets.filter((p) => p.species === "Cat" || p.species === "Group");
  const catsWaiting = cats.reduce((a, p) => a + waitingFor(p.id), 0);
  const individuals = pets.filter((p) => p.species !== "Group");
  const areas = [...new Set(tanks.map((t) => t.area || "Other"))];
  const fedChore = (area: string) => house.chores.find((c) => c.details?.action === "fed" && c.details?.area === area);

  if (!pets.length && !tanks.length) {
    return (
      <Shell active="pets">
        <h1>Pets</h1>
        <p className="muted">Nothing here yet. Once the Tankside import runs, everyone shows up here.</p>
      </Shell>
    );
  }

  return (
    <Shell active="pets" wide>
      <h1>Pets</h1>
      {cats.length > 0 && (
        <Link href="/pets/cats" className="banner quiet" style={{ borderColor: catsWaiting ? "var(--warm-line)" : "var(--line)" }}>
          <span style={{ display: "flex" }}>
            {cats
              .filter((c) => c.photo)
              .slice(0, 4)
              .map((c, i) => (
                <span key={c.id} style={{ marginLeft: i ? -12 : 0 }}>
                  <PetPhoto pet={c} size={36} />
                </span>
              ))}
          </span>
          <span>
            <strong style={{ display: "block", fontWeight: 600 }}>Feeding the cats</strong>
            <span className="small muted">{catsWaiting ? `${catsWaiting} things right now` : "All set for now"}</span>
          </span>
          <span style={{ marginLeft: "auto" }}>
            <ChevronIcon />
          </span>
        </Link>
      )}

      <Link href="/signs" className="banner quiet">
        <span>
          <strong style={{ display: "block", fontWeight: 600 }}>Signs</strong>
          <span className="small muted">Signs the pets know, and the ASL we&rsquo;re learning</span>
        </span>
        <span style={{ marginLeft: "auto" }}>
          <ChevronIcon />
        </span>
      </Link>

      <div className="petgrid">
        {individuals.map((p) => {
          const n = waitingFor(p.id);
          return (
            <Link key={p.id} href={`/pet/${p.id}`} className="card line" style={{ alignItems: "center", textAlign: "center", textDecoration: "none", color: "inherit" }}>
              <PetPhoto pet={p} size={84} />
              <strong style={{ fontSize: "1.1em" }}>{p.name}</strong>
              <span className="small muted">{p.born ? ageText(p.born) : p.species}</span>
              <span className="row small" style={{ gap: 6 }}>
                <span style={{ width: 10, height: 10, borderRadius: "50%", background: n ? "#c98a1a" : "var(--ok)" }} aria-hidden />
                {n ? `${n} waiting` : "All set"}
              </span>
            </Link>
          );
        })}
      </div>

      {tanks.length > 0 && (
        <section className="stack">
          <div className="row between">
            <h2>Tanks</h2>
            <Link href="/tanks" className="link">
              All tanks
            </Link>
          </div>
          {areas.map((a) => {
            const f = fedChore(a);
            return (
              <Link key={a} href={`/tanks#${encodeURIComponent(a)}`} className="chore" style={{ textDecoration: "none", color: "inherit" }}>
                <span className="top">
                  <span>
                    <span className="name">{a}</span>
                    <span className="sub">
                      {tanks.filter((t) => (t.area || "Other") === a).length} tanks · {f?.lastDone ? `fed ${lastDoneLabel(f.lastDone)}` : "not fed yet"}
                    </span>
                  </span>
                  <span style={{ marginLeft: "auto" }}>
                    <ChevronIcon />
                  </span>
                </span>
              </Link>
            );
          })}
        </section>
      )}
    </Shell>
  );
}
