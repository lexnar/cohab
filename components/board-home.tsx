import { BoardGlance } from "./board";
import { currentBoard } from "@/lib/board";

export async function BoardOnHome({ homeId }: { homeId: string }) {
  const { ready, board, url } = await currentBoard(homeId);
  if (!ready) return null;
  return <BoardGlance initialUrl={url} initialAt={board?.image_path ? new Date(board.updated_at).toISOString() : null} />;
}
