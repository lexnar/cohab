import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronIcon } from "@/components/icons";
import { PetPhoto, ageText } from "@/components/pets";
import { Shell } from "@/components/shell";
import { loadHouse, loadMe, loadPets } from "@/lib/home";
import { lastDoneLabel } from "@/lib/time";
import { cookies } from "next/headers";
import { CrewScene, type CrewMember } from "@/components/crew-scene";
import { PetCards } from "@/components/pet-card";
import { petCardData } from "@/lib/pet-cards";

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
  const beta = (await cookies()).get("cohab-beta")?.value === "1";

  // Where each pet sits in its painted room (painting coordinates), for the beta crew scenes.
  const SPOTS: Record<string, Omit<CrewMember, "key" | "name" | "href" | "waiting">> = {
    prophet: { pose: "stand", x: 1118, floor: 1093, size: 230 },
    jude: { pose: "stand", x: 1372, floor: 1095, size: 168 },
    helly: { pose: "sit", x: 1858, floor: 622, size: 74 },
    yittle: { pose: "sit", x: 1977, floor: 533, size: 70 },
    kitten: { pose: "sit", x: 1856, floor: 719, size: 84 },
    bobbit: { pose: "sit", x: 1972, floor: 721, size: 86 },
    patch: { pose: "sleep", x: 2040, floor: 702, size: 92, tagAbove: true },
  };
  const member = (key: string): CrewMember | null => {
    const p = individuals.find((q) => q.name.toLowerCase() === key);
    return p ? { key, name: p.name, href: `/pet/${p.id}`, waiting: waitingFor(p.id), ...SPOTS[key] } : null;
  };
  const dogs = ["prophet", "jude"].map(member).filter((m): m is CrewMember => !!m);
  const catMembers = ["helly", "yittle", "kitten", "bobbit", "patch"].map(member).filter((m): m is CrewMember => !!m);
  const drawn = new Set([...dogs, ...catMembers].map((m) => m.key));
  const others = beta ? individuals.filter((p) => !drawn.has(p.name.toLowerCase())) : individuals;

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

      {beta && (dogs.length > 0 || catMembers.length > 0) && (
        <div className="crewscenes">
          {dogs.length > 0 && <CrewScene title="The dogs" crop={[1040, 742, 620, 404]} members={dogs} />}
          {catMembers.length > 0 && <CrewScene title="The cats" crop={[1785, 376, 460, 384]} members={catMembers} />}
        </div>
      )}
      {beta && <PetCards data={petCardData(house.chores, pets)} />}

      {others.length > 0 && (
      <div className="petgrid">
        {others.map((p) => {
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
      )}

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
