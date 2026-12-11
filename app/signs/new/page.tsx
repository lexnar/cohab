import { redirect } from "next/navigation";
import { addSign } from "../../sign-actions";
import { SignForm } from "@/components/sign-form";
import { Back, Shell } from "@/components/shell";
import { loadMe, loadPets } from "@/lib/home";

export const metadata = { title: "Add a sign · CoHab" };

export default async function NewSignPage({ searchParams }: { searchParams: Promise<{ who?: string; kind?: string; error?: string }> }) {
  const { who = "ours", kind, error } = await searchParams;
  const { user, home } = await loadMe();
  if (!user || !home) redirect("/");
  const { pets } = await loadPets(home.id);
  return (
    <Shell active="pets">
      <Back href={`/signs?who=${who}`} label="Signs" />
      <h1>Add a sign</h1>
      {error === "meaning" && <p className="error">Say what it means first.</p>}
      <SignForm action={addSign} homeId={home.id} pets={pets} who={who} kind={kind} submit="Add it" />
    </Shell>
  );
}
