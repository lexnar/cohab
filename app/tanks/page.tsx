import Link from "next/link";
import { redirect } from "next/navigation";
import { completeChore } from "../actions";
import { Submit } from "@/components/client";
import { Back, Shell } from "@/components/shell";
import { TankShape } from "@/components/tank-shape";
import { loadHouse, loadMe, loadPets, nameOf } from "@/lib/home";
import { lastDoneLabel } from "@/lib/time";

export const metadata = { title: "Tanks · CoHab" };

export default async function TanksPage() {
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const [house, { tanks }] = await Promise.all([loadHouse(home.id, user.id, members.length), loadPets(home.id)]);
  const areas = [...new Set(tanks.map((t) => t.area || "Other"))];
  const wc = (tankId: string) => house.chores.find((c) => c.tank_id === tankId && c.details?.action === "wc");

  return (
    <Shell active="pets" wide>
      <Back href="/pets" label="Pets" />
      <h1>Tanks</h1>
      {areas.map((a) => {
        const fed = house.chores.find((c) => c.details?.action === "fed" && c.details?.area === a);
        const list = tanks.filter((t) => (t.area || "Other") === a);
        return (
          <section key={a} id={encodeURIComponent(a)} className="stack">
            <div className="row between wrap">
              <span>
                <h2>{a}</h2>
                <span className="small muted">{fed?.lastDone ? `Fed ${lastDoneLabel(fed.lastDone)} · ${nameOf(members, fed.lastBy, user.id, fed.lastByName)}` : "Not fed yet"}</span>
              </span>
              {fed && (
                <form action={completeChore.bind(null, fed.id, "/tanks")}>
                  <Submit className={fed.due ? "btn primary small" : "btn small"} pendingText="Saving…">
                    {fed.due ? `Fed all ${list.length}` : "Fed them again"}
                  </Submit>
                </form>
              )}
            </div>
            <div className="tankgrid">
              {list.map((t) => {
                const w = wc(t.id);
                return (
                  <Link key={t.id} href={`/tank/${t.id}`} className="card line" style={{ textDecoration: "none", color: "inherit", alignItems: "center", textAlign: "center", gap: 6 }}>
                    <TankShape tank={t} max={110} />
                    <strong>{t.name}</strong>
                    <span className="small muted">{w?.lastDone ? `Water change ${lastDoneLabel(w.lastDone)}` : "No water change logged"}</span>
                  </Link>
                );
              })}
            </div>
          </section>
        );
      })}
    </Shell>
  );
}
