import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// What an NFC tag opens. The tag holds this short address; what it leads to is set in the
// floor plan editor, so it can change without rewriting the tag.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const origin = new URL(request.url).origin;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.redirect(`${origin}/`);
  const supabase = await createClient();
  const { data } = await supabase.from("markers").select("target").eq("id", id).maybeSingle();
  const target = data?.target && /^\/[^\s]*$/.test(data.target) ? data.target : `/marker/${id}`;
  // Not signed in (or not in this home): the sign-in screen, then back here.
  return NextResponse.redirect(`${origin}${data ? target : "/"}`);
}
