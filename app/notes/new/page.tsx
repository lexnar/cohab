import { redirect } from "next/navigation";
import { Back, Shell } from "@/components/shell";
import { loadMe } from "@/lib/home";
import { Composer } from "./composer";

export const metadata = { title: "Leave a note · CoHab" };

export default async function NewNotePage() {
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const others = members.filter((m) => m.id !== user.id).map((m) => ({ id: m.id, name: m.display_name || "Someone" }));
  return (
    <Shell active="notes">
      <Back href="/notes" label="Notes" />
      <h1>Leave a note</h1>
      {others.length ? <Composer people={others} /> : <p className="muted">Once someone joins your home, you can leave them notes here.</p>}
    </Shell>
  );
}
