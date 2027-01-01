import { createClient } from "@/lib/supabase/server";
import type { Pet, Tank } from "@/lib/home";
import { HouseSceneView, type SceneSpot } from "./house-scene-view";
import { loadWeather, weatherCoords } from "@/lib/weather";
import { CAT_ROOM, LITTER_SPOTS, TANK_SPOTS } from "@/lib/house-map";

// The painted house on Home: pets wander their rooms, the washer and dryer run while a load is
// going, and the pets, tanks and rooms are tappable. Positions live in lib/house-map.ts.
export async function HouseScene({ hero = false, homeId, pets, tanks, tankStatus = {}, litterStatus = {} }: { hero?: boolean; homeId: string; pets: Pet[]; tanks: Tank[]; tankStatus?: Record<string, { text: string; calm: boolean }>; litterStatus?: Record<string, { text: string; calm: boolean }> }) {
  const supabase = await createClient();
  const [wx, coords] = await Promise.all([loadWeather(homeId), weatherCoords(homeId)]);
  const { data: cds } = await supabase
    .from("countdowns")
    .select("id, label, ends_at, chore_id")
    .eq("home_id", homeId)
    .is("cleared_at", null)
    .gte("ends_at", new Date().toISOString())
    .order("ends_at");
  type Cd = { id: string; label: string; ends_at: string; chore_id: string };
  const washer = (cds ?? []).find((c) => /wash/i.test(c.label as string)) as Cd | undefined;
  const dryer = (cds ?? []).find((c) => /dry/i.test(c.label as string)) as Cd | undefined;

  const pet = (name: string) => pets.find((p) => p.name.toLowerCase() === name);
  const spots: SceneSpot[] = [];
  const taken = new Set<string>();
  for (const t of TANK_SPOTS) {
    const tank = tanks.find((k) => !taken.has(k.id) && t.match.test(k.name));
    if (!tank) continue;
    taken.add(tank.id);
    spots.push({ x: t.x, y: t.y, w: t.w, h: t.h, href: `/tank/${tank.id}`, label: `${tank.name}, ${t.where}`, card: tank.id, status: tankStatus[tank.id], big: t.big });
  }
  spots.unshift({ ...CAT_ROOM, href: "/pets/cats", label: "The cat room" });
  for (const key of ["entry", "catroom"] as const) {
    if (!litterStatus[key]) continue;
    const [x, y, w, h] = LITTER_SPOTS[key];
    spots.push({ x, y, w, h, href: "/pets/cats", label: key === "entry" ? "Foyer litter box" : "Cat room litter boxes", litter: key, status: litterStatus[key] });
  }

  const petLinks: Record<string, { href: string; label: string } | null> = {};
  for (const n of ["prophet", "jude", "patch", "bobbit", "yittle", "kitten", "helly"]) {
    const p = pet(n);
    petLinks[n] = p ? { href: `/pet/${p.id}`, label: `${p.name}: quick look` } : null;
  }

  return <HouseSceneView hero={hero} coords={coords} weather={wx ? { now: wx.now, sun: wx.sun } : null} spots={spots} pets={petLinks} washer={washer ? { endsAt: washer.ends_at, href: `/chore/${washer.chore_id}` } : null} dryer={dryer ? { endsAt: dryer.ends_at, href: `/chore/${dryer.chore_id}` } : null} />;
}
