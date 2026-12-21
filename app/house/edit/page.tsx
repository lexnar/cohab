import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { addFloor } from "../../actions";
import { Submit } from "@/components/client";
import { Back, Shell } from "@/components/shell";
import { loadHouse, loadMe, loadPets, roomLabel } from "@/lib/home";
import type { ItemRow } from "@/lib/furniture";
import type { MarkerRow, Target } from "@/lib/markers";
import { createClient } from "@/lib/supabase/server";
import { FloorEditor } from "./editor";

export const metadata = { title: "Edit the floor plan · CoHab" };

export default async function EditHousePage({ searchParams }: { searchParams: Promise<{ floor?: string; saved?: string }> }) {
  const sp = await searchParams;
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const [house, { pets, tanks }] = await Promise.all([loadHouse(home.id, user.id, members.length), loadPets(home.id)]);
  const floor = house.floors.find((f) => f.id === sp.floor) ?? house.floors[0];
  const supabase = await createClient();
  const [{ data: markers }, { data: furniture }] = floor
    ? await Promise.all([
        supabase.from("markers").select("id, floor_id, kind, label, notes, target, x, y").eq("floor_id", floor.id),
        supabase.from("furniture").select("id, floor_id, kind, label, x, y, w, h, link, notes").eq("floor_id", floor.id),
      ])
    : [{ data: [] }, { data: [] }];
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? "cohabapp.vercel.app"}`;

  // Everything an NFC tag (or a piece of furniture) can open.
  const targets: Target[] = [
    { href: "/", label: "Home" },
    ...(pets.some((p) => p.species === "Cat" || p.species === "Group") ? [{ href: "/pets/cats", label: "Feeding the cats (checklist)" }] : []),
    ...pets.filter((p) => p.species !== "Group").map((p) => ({ href: `/pet/${p.id}`, label: `${p.name}'s page` })),
    ...[...new Set(tanks.map((t) => t.area || "Other"))].map((a) => ({ href: `/tanks#${encodeURIComponent(a)}`, label: `${a} tanks` })),
    ...tanks.map((t) => ({ href: `/tank/${t.id}`, label: `Tank: ${t.name}` })),
    ...house.rooms.filter((r) => r.kind === "room").map((r) => ({ href: `/room/${r.id}`, label: `Room: ${roomLabel(r)}` })),
    ...house.chores.filter((c) => !c.pet_id && !c.tank_id).map((c) => ({ href: `/chore/${c.id}`, label: `Chore: ${c.name}` })),
    // Pet and tank chores too, so a tag on the food bin or a tank can log them with a tap.
    ...house.chores.filter((c) => c.pet_id).map((c) => ({ href: `/chore/${c.id}`, label: `${pets.find((p) => p.id === c.pet_id)?.name ?? "Pet"}: ${c.name}` })),
    ...house.chores.filter((c) => c.tank_id).map((c) => ({ href: `/chore/${c.id}`, label: `${tanks.find((t) => t.id === c.tank_id)?.name ?? "Tank"}: ${c.name}` })),
  ];

  return (
    <Shell active="house" wide>
      <Back href={`/house${floor ? `?floor=${floor.id}` : ""}`} label="House" />
      <h1>Edit the floor plan</h1>
      {sp.saved && <p className="banner ok">Saved. Your NFC tag addresses are ready below once you select a tag.</p>}
      {house.floors.length > 1 && (
        <nav className="chips" aria-label="Floors">
          {house.floors.map((f) => (
            <a key={f.id} href={`/house/edit?floor=${f.id}`} className="chip" aria-current={f.id === floor?.id ? "page" : undefined}>
              {f.name}
            </a>
          ))}
        </nav>
      )}
      {floor ? (
        <FloorEditor
          key={floor.id + (sp.saved ?? "")}
          back={`/house?floor=${floor.id}`}
          origin={origin}
          targets={targets}
          initial={{
            floor: { id: floor.id, name: floor.name, width: floor.width, height: floor.height },
            rooms: house.rooms.filter((r) => r.floor_id === floor.id).map((r) => ({ ...r, key: r.id })),
            markers: ((markers ?? []) as MarkerRow[]).map((m) => ({ ...m, x: Number(m.x), y: Number(m.y), key: m.id })),
            items: ((furniture ?? []) as ItemRow[]).map((f) => ({ ...f, key: f.id })),
          }}
        />
      ) : (
        <p className="muted">No floors yet.</p>
      )}
      <details>
        <summary className="link">Add another floor</summary>
        <form action={addFloor} className="row" style={{ marginTop: 8 }}>
          <input name="name" className="field" maxLength={40} placeholder="e.g. Garage" aria-label="Floor name" />
          <Submit className="btn">Add</Submit>
        </form>
      </details>
    </Shell>
  );
}
