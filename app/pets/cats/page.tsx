import { redirect } from "next/navigation";
import { completeMany } from "../../actions";
import { Submit } from "@/components/client";
import { PetPhoto, TaskRow } from "@/components/pets";
import { Back, Shell } from "@/components/shell";
import { currentSlot, loadHouse, loadMe, loadPets } from "@/lib/home";

export const metadata = { title: "Feeding the cats · CoHab" };

// The cats' checklist: shared things first, then each cat with their bowl and what they get now.
export default async function CatsPage() {
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const [house, { pets }] = await Promise.all([loadHouse(home.id, user.id, members.length), loadPets(home.id)]);
  const cats = pets.filter((p) => p.species === "Cat" || p.species === "Group");
  const now = (petId: string) => house.chores.filter((c) => c.pet_id === petId && c.kind === "obligation" && c.every_days === 1);
  const due = cats.flatMap((p) => now(p.id).filter((c) => c.due));
  const evening = currentSlot() === "pm";

  return (
    <Shell active="pets">
      <Back href="/pets" label="Pets" />
      <div className="stack" style={{ gap: 4 }}>
        <h1>Feeding the cats</h1>
        <p className="muted">{due.length ? `${evening ? "Evening" : "Morning"} round. Tap each one as you do it.` : `${evening ? "Evening" : "Morning"} round is done. Nice.`}</p>
      </div>

      {cats.map((p) => {
        const tasks = now(p.id);
        if (!tasks.length) return null;
        return (
          <section key={p.id} className="stack">
            <div className="row">
              <PetPhoto pet={p} size={48} />
              <span>
                <strong style={{ display: "block", fontSize: "1.1em" }}>{p.species === "Group" ? "Everyone" : p.name}</strong>
                <span className="small muted">{p.bowl || p.notes}</span>
              </span>
            </div>
            {tasks.map((c) => (
              <TaskRow key={c.id} c={c} members={members} meId={user.id} back="/pets/cats" />
            ))}
          </section>
        );
      })}

      {due.length > 1 && (
        <form action={completeMany.bind(null, due.map((c) => c.id), "/pets/cats")}>
          <Submit className="btn primary block" pendingText="Saving…">
            Mark all {due.length} done
          </Submit>
        </form>
      )}
    </Shell>
  );
}
