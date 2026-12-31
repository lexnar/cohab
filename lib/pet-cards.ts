import type { ChoreState, Pet, Tank } from "@/lib/home";
import { LITTER_SPOTS, TANK_SPOTS, cropAround } from "@/lib/house-map";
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

// A tank's quick card: what's in it and how its care stands. The "last done" text is worked
// out here on the server so the browser shows exactly what the tank page would.
export type TankCardTask = { id: string; label: string; last: string; due: boolean };
export type TankCardData = {
  id: string;
  name: string;
  facts: string;
  stock: string[];
  crop: [number, number, number, number] | null; // where it sits in the house painting
  tasks: TankCardTask[];
  status: { text: string; calm: boolean };
};

export function tankCardData(chores: ChoreState[], tanks: Tank[], label: (d: string | null) => string): TankCardData[] {
  // Same spot assignment as the house: each spot goes to the first tank whose name matches.
  const spotOf = new Map<string, (typeof TANK_SPOTS)[number]>();
  for (const sp of TANK_SPOTS) {
    const t = tanks.find((k) => !spotOf.has(k.id) && sp.match.test(k.name));
    if (t) spotOf.set(t.id, sp);
  }
  return tanks.map((t) => {
    const fed = chores.find((c) => c.details?.action === "fed" && c.details?.area === t.area);
    const care = chores.filter((c) => c.tank_id === t.id);
    // Chores are often named "Water change · 33 Long"; inside the tank's own card the name is noise.
    const esc = t.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const short = (n: string) => n.replace(new RegExp(`\\s*[·\\-–—:,]?\\s*(the\\s+)?${esc}\\s*$`, "i"), "").trim() || n;
    const tasks: TankCardTask[] = [
      ...(fed ? [{ id: fed.id, label: "Fed", last: fed.lastDone ? `Last ${label(fed.lastDone)} (with the ${t.area.toLowerCase()} tanks)` : "Not fed yet", due: fed.due }] : []),
      ...care.map((c) => ({ id: c.id, label: short(c.name), last: c.lastDone ? `Last done ${label(c.lastDone)}` : "Not logged yet", due: c.due })),
    ];
    const waiting = tasks.filter((x) => x.due);
    return {
      id: t.id,
      name: t.name,
      facts: [t.gallons ? `${t.gallons} gal` : "", t.area, t.stand ? `on the ${t.stand}` : ""].filter(Boolean).join(" · "),
      stock: t.stock ?? [],
      crop: (() => { const sp = spotOf.get(t.id); return sp ? cropAround(sp.x, sp.y, sp.w, sp.h) : null; })(),
      tasks,
      status: !tasks.length ? { text: "No care set up", calm: true } : waiting.length ? { text: waiting.length === 1 ? waiting[0].label : `${waiting.length} to do`, calm: false } : { text: "All good", calm: true },
    };
  });
}

// Litter boxes: the foyer box and the cat room boxes, each with the litter tasks for its room.
export type LitterCardData = {
  key: "entry" | "catroom";
  title: string;
  sub: string;
  crop: [number, number, number, number];
  tasks: TankCardTask[];
  status: { text: string; calm: boolean };
};

export function litterCardData(chores: ChoreState[], rooms: { id: string; name: string }[], label: (d: string | null) => string): LitterCardData[] {
  const roomName = new Map(rooms.map((r) => [r.id, r.name]));
  const litter = chores.filter((c) => /litter|scoop/i.test(c.name));
  const isEntry = (c: ChoreState) => /entry|foyer|front/i.test(`${c.room_id ? roomName.get(c.room_id) ?? "" : ""} ${c.name}`);
  const groups: { key: LitterCardData["key"]; title: string; sub: string; crop: [number, number, number, number]; list: ChoreState[] }[] = [
    { key: "entry", title: "Foyer litter box", sub: "By the front door", crop: cropAround(...LITTER_SPOTS.entry), list: litter.filter(isEntry) },
    { key: "catroom", title: "Cat room litter", sub: "The cat room boxes", crop: cropAround(...LITTER_SPOTS.catroom), list: litter.filter((c) => !isEntry(c)) },
  ];
  return groups
    .filter((g) => g.list.length)
    .map((g) => {
      const tasks = g.list.map((c) => ({ id: c.id, label: c.name.replace(/\s*·\s*(entryway|cat room)\b/i, ""), last: c.lastDone ? `Last done ${label(c.lastDone)}` : "Not done yet", due: c.due }));
      const waiting = tasks.filter((t) => t.due);
      return { key: g.key, title: g.title, sub: g.sub, crop: g.crop, tasks, status: waiting.length ? { text: waiting.length === 1 ? waiting[0].label : `${waiting.length} to do`, calm: false } : { text: "All good", calm: true } };
    });
}
