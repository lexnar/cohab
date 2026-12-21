import Link from "next/link";
import { redirect } from "next/navigation";
import { forgetTag } from "../tag-actions";
import { Submit } from "@/components/client";
import { Back, Shell } from "@/components/shell";
import { TagWriter } from "@/components/tag-writer";
import { loadHouse, loadMe } from "@/lib/home";
import { createClient } from "@/lib/supabase/server";
import { lastDoneLabel } from "@/lib/time";

export const metadata = { title: "Tags · CoHab" };

export default async function TagsPage({ searchParams }: { searchParams: Promise<{ set?: string }> }) {
  const { set } = await searchParams;
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const supabase = await createClient();
  const [{ data: tags, error }, house] = await Promise.all([
    supabase.from("tags").select("id, chore_id, created_at").eq("home_id", home.id).order("created_at", { ascending: false }),
    loadHouse(home.id, user.id, members.length),
  ]);
  const name = (id: string | null) => house.chores.find((c) => c.id === id);
  const justSet = set ? name((tags ?? []).find((t) => t.id === set)?.chore_id ?? null) : null;
  const blank = (tags ?? []).filter((t) => !t.chore_id || !name(t.chore_id));
  const ready = (tags ?? []).filter((t) => t.chore_id && name(t.chore_id));

  return (
    <Shell active="house">
      <Back href="/house" label="House" />
      <h1>Tags</h1>
      {justSet && <p className="banner ok">All set. Tapping that tag logs {justSet.name}.</p>}
      {error && <p className="banner quiet">Tags need 0017_tags.sql run in Supabase first.</p>}

      <section className="card stack">
        <h2>Add a tag</h2>
        <p className="muted small">Stick an empty NFC sticker anywhere: a tank, the litter area, the trash can, your desk at work. Then tap Set up a tag and hold your phone to it. Or write a stack of blank ones now and set each up the first time you tap it.</p>
        <TagWriter />
      </section>

      {ready.length > 0 && (
        <section className="card stack">
          <h2>Ready</h2>
          <ul className="taglist">
            {ready.map((t) => {
              const c = name(t.chore_id)!;
              return (
                <li key={t.id}>
                  <span>
                    <strong>{c.name}</strong>
                    <span className="muted small">{c.lastDone ? `Last done ${lastDoneLabel(c.lastDone)}` : "Not logged yet"}</span>
                  </span>
                  <Link className="btn small outline" href={`/tag/${t.id}/setup`}>
                    Change
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {blank.length > 0 && (
        <section className="card stack">
          <h2>Blank</h2>
          <p className="muted small">Written but not set up. Tap one with your phone and it asks what it&rsquo;s for.</p>
          <ul className="taglist">
            {blank.map((t, i) => (
              <li key={t.id}>
                <span>Blank tag {blank.length - i}</span>
                <span className="row" style={{ gap: 6 }}>
                  <Link className="btn small outline" href={`/tag/${t.id}/setup`}>
                    Set up
                  </Link>
                  <form action={forgetTag.bind(null, t.id)}>
                    <Submit className="link small">Forget</Submit>
                  </form>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Shell>
  );
}
