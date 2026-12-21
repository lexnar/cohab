import { redirect } from "next/navigation";
import { Back, Shell } from "@/components/shell";
import { TagSetup, type Thing } from "@/components/tag-setup";
import { loadHouse, loadMe, loadPets, roomLabel } from "@/lib/home";
import { createClient } from "@/lib/supabase/server";
import { VERBS, verbOf } from "@/lib/vocab";

export const metadata = { title: "Set up a tag · CoHab" };

const ERR: Record<string, string> = { verb: "Pick what you do here.", save: "That didn't save. If tags are new, run 0017_tags.sql in Supabase first." };

export default async function TagSetupPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ e?: string }> }) {
  const { id } = await params;
  const { e } = await searchParams;
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const supabase = await createClient();
  const [{ data: tag }, house, { pets, tanks }, { data: items }] = await Promise.all([
    supabase.from("tags").select("id, chore_id").eq("id", id).maybeSingle(),
    loadHouse(home.id, user.id, members.length),
    loadPets(home.id),
    supabase.from("furniture").select("id, floor_id, kind, label, x, y, w, h").eq("home_id", home.id),
  ]);
  if (!tag) redirect(`/tag/${id}`);
  const current = house.chores.find((c) => c.id === tag.chore_id);

  // The room a piece of furniture sits in, so a chore on it lands in the right room.
  const roomOf = (it: { floor_id: string; x: number; y: number; w: number; h: number }) => {
    const cx = it.x + it.w / 2, cy = it.y + it.h / 2;
    return house.rooms.find((r) => r.floor_id === it.floor_id && r.kind === "room" && cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h)?.id ?? "";
  };
  const things: Thing[] = [
    ...tanks.map((t) => ({ key: `tank:${t.id}`, label: t.name, group: "Tanks" })),
    ...pets.filter((p) => p.species !== "Group").map((p) => ({ key: `pet:${p.id}`, label: p.name, group: "Pets" })),
    ...((items ?? []) as { id: string; floor_id: string; kind: string; label: string; x: number; y: number; w: number; h: number }[])
      .filter((it) => it.label.trim() && it.kind !== "tank")
      .map((it) => ({ key: `item:${it.id}`, label: it.label.trim(), group: it.kind === "litter" ? "Litter boxes" : "Things in the house", room: roomOf(it) })),
    ...house.rooms.filter((r) => r.kind === "room" && r.name.trim()).map((r) => ({ key: `room:${r.id}`, label: roomLabel(r), group: "Rooms", room: r.id })),
  ];
  // Dedupe things with the same label in a group (e.g. three "XL Breeze" boxes).
  const seen = new Set<string>();
  const uniq = things.filter((t) => (seen.has(`${t.group}|${t.label}`) ? false : (seen.add(`${t.group}|${t.label}`), true)));

  const verbs = [...new Set([...house.chores.map((c) => verbOf(c.name)).filter((v): v is string => Boolean(v)), ...VERBS])];
  const chores = house.chores.map((c) => ({ id: c.id, name: c.name, tank: c.tank_id ?? "", pet: c.pet_id ?? "", room: c.room_id ?? "", last: c.lastDone ?? "" }));

  return (
    <Shell active="house">
      <Back href="/tags" label="Tags" />
      <h1>What happens here?</h1>
      {current ? (
        <p className="muted">
          Right now a tap logs <strong>{current.name}</strong>. Pick something else to change it.
        </p>
      ) : (
        <p className="muted">Two picks and this tag is ready. You can change it anytime.</p>
      )}
      {e && ERR[e] && <p className="banner quiet">{ERR[e]}</p>}
      <TagSetup tagId={id} verbs={verbs} things={uniq} chores={chores} />
    </Shell>
  );
}
