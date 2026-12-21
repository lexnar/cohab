import { redirect } from "next/navigation";
import { Board } from "@/components/board";
import { Shell } from "@/components/shell";
import { currentBoard } from "@/lib/board";
import { loadMe } from "@/lib/home";

export const metadata = { title: "Board · CoHab" };
export const dynamic = "force-dynamic";

export default async function BoardPage() {
  const { user, home } = await loadMe();
  if (!user || !home) redirect("/");
  const { ready, board, url } = await currentBoard(home.id);
  return (
    <Shell active="home" wide>
      {!ready && <p className="banner quiet">The board needs 0019_board.sql run in Supabase first.</p>}
      <Board initialUrl={url} initialAt={board?.image_path ? new Date(board.updated_at).toISOString() : null} />
    </Shell>
  );
}
