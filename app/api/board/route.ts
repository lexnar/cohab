import { NextResponse } from "next/server";
import { currentBoard } from "@/lib/board";
import { loadMe } from "@/lib/home";

export const dynamic = "force-dynamic";

// For screens showing the board to notice when someone else changed it.
export async function GET() {
  const { user, home } = await loadMe();
  if (!user || !home) return NextResponse.json({ updated_at: null, url: null }, { status: 401 });
  const { board, url } = await currentBoard(home.id);
  return NextResponse.json({ updated_at: board?.image_path ? new Date(board.updated_at).toISOString() : null, url, by: board?.by_id ?? null });
}
