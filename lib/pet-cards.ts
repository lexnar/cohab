import type { ChoreState, Pet } from "@/lib/home";
import { choreLabel } from "@/lib/home";

// What a pet's quick card needs: who they are and today's care, small enough to send to the
// browser for every pet at once so cards open instantly.
export type CardTask = { id: string; label: string; sub: string; done: boolean; twice: boolean; am: boolean; pm: boolean };
export type PetCardData = {
  id: string;
  key: string; // lower-case name, matches the art in /public/scene
  name: string;
  facts: string;
  chips: string[];
  photo: string | null;
  tasks: CardTask[];
  shared: { count: number; open: number } | null; // the cats' shared dinner and meds
};

function ageText(born: string | null) {
  if (!born) return "";
  const days = Math.floor((Date.now() - new Date(born).getTime()) / 86400000);
  if (days < 0) return "";
  if (days < 7 * 26) return `${Math.max(1, Math.round(days / 7))} weeks`;
  const years = days / 365.25;
  return years < 2 ? `${Math.round(years * 12)} months` : `${Math.floor(years)} years`;
}

const lite = (c: ChoreState): CardTask => ({
  id: c.id,
  label: choreLabel(c),
  sub: [c.details?.amount, c.details?.where].filter(Boolean).join(" · "),
  done: !c.due && c.lastDone != null,
  twice: c.twice,
  am: c.doneSlots.am,
  pm: c.doneSlots.pm,
});

export function petCardData(chores: ChoreState[], pets: Pet[]): PetCardData[] {
  const group = pets.find((p) => p.species === "Group");
  const groupTasks = group ? chores.filter((c) => c.pet_id === group.id && (c.every_days === 1 || c.due)) : [];
  return pets
    .filter((p) => p.species !== "Group")
    .map((p) => {
      const mine = chores.filter((c) => c.pet_id === p.id && (c.every_days === 1 || c.due));
      return {
        id: p.id,
        key: p.name.toLowerCase(),
        name: p.name,
        facts: [p.species, ageText(p.born)].filter(Boolean).join(" · "),
        chips: [p.spot ? `Eats: ${p.spot}` : "", p.bowl ? `Bowl: ${p.bowl}` : ""].filter(Boolean),
        photo: p.photo ?? null,
        tasks: mine.map(lite),
        shared: p.species === "Cat" && groupTasks.length ? { count: groupTasks.length, open: groupTasks.filter((c) => c.due).length } : null,
      };
    });
}
