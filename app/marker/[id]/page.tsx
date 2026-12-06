import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FloorMap } from "@/components/floor-map";
import { Back, Shell } from "@/components/shell";
import { loadHouse, loadMe } from "@/lib/home";
import { kindOf, markerColor, type MarkerRow } from "@/lib/markers";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "On the map · CoHab" };

// One thing on the floor plan: what and where it is, its notes, and what its tag opens.
export default async function MarkerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const supabase = await createClient();
  const { data } = await supabase.from("markers").select("id, floor_id, kind, label, notes, target, x, y").eq("id", id).maybeSingle();
  if (!data) notFound();
  const m = data as MarkerRow;
  const house = await loadHouse(home.id, user.id, members.length);
  const floor = house.floors.find((f) => f.id === m.floor_id);
  const k = kindOf(m.kind);
  return (
    <Shell active="house">
      <Back href={`/house?floor=${m.floor_id}`} label="House" />
      <div className="row">
        <span className="av" style={{ background: "var(--surface)", border: `3px solid ${markerColor(m.kind)}` }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={markerColor(m.kind)} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d={k.path} />
          </svg>
        </span>
        <div>
          <h1>{m.label || k.label}</h1>
          <span className="muted">
            {k.label}
            {floor ? ` · ${floor.name}` : ""}
          </span>
        </div>
      </div>
      {m.notes && <p className="card" style={{ whiteSpace: "pre-wrap" }}>{m.notes}</p>}
      {m.target && (
        <Link href={m.target} className="btn primary">
          Open what this tag is for
        </Link>
      )}
      {floor && <FloorMap floor={floor} rooms={house.rooms.filter((r) => r.floor_id === floor.id)} markers={[m]} highlight={m.id} />}
      <Link href={`/house/edit?floor=${m.floor_id}`} className="link">
        Edit on the floor plan
      </Link>
    </Shell>
  );
}
