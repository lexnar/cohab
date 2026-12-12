"use server";

import { randomBytes, randomInt } from "node:crypto";
import { adminConfigured, createAdmin } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Letters and digits that can't be mixed up when read across a room (no 0/O, 1/I/L).
const ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const makeCode = () => Array.from({ length: 6 }, () => ABC[randomInt(ABC.length)]).join("");
const clean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

type Start = { ok: true; code: string; id: string; secret: string } | { ok: false; error: string };

// The display asks for a code. It keeps the secret; only the code is shown on screen.
export async function startDisplayPair(): Promise<Start> {
  if (!adminConfigured) return { ok: false, error: "Phone sign-in isn't set up yet (the secret key is missing in Vercel)." };
  const db = createAdmin();
  await db.from("display_pairs").delete().lt("expires_at", new Date().toISOString());
  for (let i = 0; i < 5; i++) {
    const code = makeCode();
    const secret = randomBytes(32).toString("base64url");
    const { data, error } = await db.from("display_pairs").insert({ code, secret }).select("id").single();
    if (data) return { ok: true, code, id: data.id, secret };
    if (error && !/duplicate|unique/i.test(error.message)) {
      console.error("display pair insert failed:", error.code, error.message);
      return { ok: false, error: "Couldn't make a code. Try again in a moment." };
    }
  }
  return { ok: false, error: "Couldn't make a code. Try again in a moment." };
}

type Check = { state: "waiting" } | { state: "ready"; token_hash: string } | { state: "expired" };

// The display checks every couple of seconds. Once a phone approves, it gets the one-time
// sign-in exactly once, and the row is gone.
export async function checkDisplayPair(id: string, secret: string): Promise<Check> {
  if (!adminConfigured || !id || !secret) return { state: "expired" };
  const db = createAdmin();
  const { data } = await db.from("display_pairs").select("secret, token_hash, expires_at").eq("id", id).maybeSingle();
  if (!data || data.secret !== secret) return { state: "expired" };
  if (data.token_hash) {
    await db.from("display_pairs").delete().eq("id", id);
    return { state: "ready", token_hash: data.token_hash };
  }
  if (new Date(data.expires_at) < new Date()) {
    await db.from("display_pairs").delete().eq("id", id);
    return { state: "expired" };
  }
  return { state: "waiting" };
}

export type ApproveState = { ok?: boolean; error?: string } | null;

// On your phone (signed in): type the display's code, and the display signs in as you.
export async function approveDisplayPair(_prev: ApproveState, form: FormData): Promise<ApproveState> {
  if (!adminConfigured) return { error: "Phone sign-in isn't set up yet (the secret key is missing in Vercel)." };
  const code = clean(String(form.get("code") ?? ""));
  if (code.length !== 6) return { error: "The code is 6 letters and numbers." };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user?.email) return { error: "Sign in on this phone first." };

  const db = createAdmin();
  const { data: row } = await db
    .from("display_pairs")
    .select("id, token_hash, expires_at")
    .eq("code", code)
    .maybeSingle();
  if (!row || row.token_hash || new Date(row.expires_at) < new Date()) {
    return { error: "That code didn't match a display. Check it, or tap “Get a new code” on the display." };
  }

  const { data: link, error } = await db.auth.admin.generateLink({ type: "magiclink", email: user.email });
  const token_hash = link?.properties?.hashed_token;
  if (error || !token_hash) {
    console.error("display pair link failed:", error?.code, error?.message);
    return { error: "Couldn't sign the display in. Try again in a moment." };
  }

  await db.from("display_pairs").update({ token_hash, user_id: user.id }).eq("id", row.id).is("token_hash", null);
  return { ok: true };
}
