import { createClient } from "@/lib/supabase/server";
import type { Pet, Tank } from "@/lib/home";
import { HouseSceneView, type SceneSpot } from "./house-scene-view";
import { loadWeather } from "@/lib/weather";

// The painted house on Home: pets wander their rooms, the washer runs while a load is going,
// and the pets, tanks and rooms are tappable. Art is fixed to the painting (2576×1449).
const TANK_SPOTS: { match: RegExp; x: number; y: number; w: number; h: number; where: string }[] = [
  { match: /\b60\b|breeder/i, x: 1380, y: 530, w: 150, h: 85, where: "bedroom" },
  { match: /\b33\b|long/i, x: 1424, y: 844, w: 198, h: 186, where: "living room" },
  { match: /\b24\b|lifegard/i, x: 2100, y: 1218, w: 122, h: 72, where: "laundry room" },
];

export async function HouseScene({ homeId, pets, tanks, tankStatus = {} }: { homeId: string; pets: Pet[]; tanks: Tank[]; tankStatus?: Record<string, { text: string; calm: boolean }> }) {
  const supabase = await createClient();
  const wx = await loadWeather(homeId);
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
  for (const t of TANK_SPOTS) {
    const tank = tanks.find((k) => t.match.test(k.name));
    spots.push({ x: t.x, y: t.y, w: t.w, h: t.h, href: tank ? `/tank/${tank.id}` : "/tanks", label: tank ? `${tank.name}, ${t.where}` : `Tanks in the ${t.where}`, card: tank?.id, status: tank ? tankStatus[tank.id] : undefined });
  }
  spots.push({ x: 1785, y: 380, w: 455, h: 330, href: "/pets/cats", label: "The cat room" });

  const petLinks: Record<string, { href: string; label: string } | null> = {};
  for (const n of ["prophet", "jude", "patch", "bobbit", "yittle", "kitten", "helly"]) {
    const p = pet(n);
    petLinks[n] = p ? { href: `/pet/${p.id}`, label: `${p.name}: quick look` } : null;
  }

  return <HouseSceneView weather={wx ? { now: wx.now, sun: wx.sun } : null} spots={spots} pets={petLinks} washer={washer ? { endsAt: washer.ends_at, href: `/chore/${washer.chore_id}` } : null} dryer={dryer ? { endsAt: dryer.ends_at, href: `/chore/${dryer.chore_id}` } : null} />;
}
