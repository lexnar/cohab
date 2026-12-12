import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// What this deployment can see, as yes/no only. Never returns a key or any part of one.
export function GET() {
  const name = process.env.SUPABASE_SECRET_KEY ? "SUPABASE_SECRET_KEY" : process.env.SUPABASE_SERVICE_ROLE_KEY ? "SUPABASE_SERVICE_ROLE_KEY" : null;
  const v = (process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  const kind = !v ? "none" : v.startsWith("sb_secret_") ? "secret key" : v.startsWith("sb_publishable_") ? "publishable key (wrong one)" : v.split(".").length === 3 ? "legacy key" : "unrecognized";
  const similar = Object.keys(process.env).filter((k) => /SECRET|SERVICE/i.test(k) && /SUPA/i.test(k) && k !== name);
  return NextResponse.json({
    commit: (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7) || null,
    environment: process.env.VERCEL_ENV ?? null,
    supabaseUrl: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
    secretKeyFoundAs: name,
    secretKeyKind: kind,
    similarNames: similar,
  });
}
