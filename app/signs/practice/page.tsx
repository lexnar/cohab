import { redirect } from "next/navigation";
import { Back, Shell } from "@/components/shell";
import { Practice, type Card } from "@/components/signs";
import { loadMe, loadPets } from "@/lib/home";
import { loadSigns, signMedia } from "@/lib/signs";

export const metadata = { title: "Practice signs · CoHab" };

export default async function PracticePage({ searchParams }: { searchParams: Promise<{ who?: string }> }) {
  const { who = "all" } = await searchParams;
  const { user, home } = await loadMe();
  if (!user || !home) redirect("/");
  const [{ pets }, signs] = await Promise.all([loadPets(home.id), loadSigns(home.id)]);
  const mine = signs.filter((s) => s.kind === "sign" && (s.media_path || s.how) && (who === "all" ? true : who === "ours" ? !s.pet_id : s.pet_id === who));
  const urls = await signMedia(mine);
  const cards: Card[] = mine.map((s) => ({ id: s.id, meaning: s.meaning, how: s.how, asl_word: s.asl_word, url: s.media_path ? (urls[s.media_path] ?? null) : null, kind: s.media_kind }));
  const name = pets.find((p) => p.id === who)?.name;
  return (
    <Shell active="pets">
      <Back href={`/signs?who=${who}`} label="Signs" />
      <h1>Practice{name ? `: ${name}'s signs` : who === "ours" ? ": our ASL" : ""}</h1>
      <Practice cards={cards} back={`/signs?who=${who}`} />
    </Shell>
  );
}
