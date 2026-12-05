"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeNext } from "@/lib/safe";
import { createClient } from "@/lib/supabase/server";

export type SignInState = { sent?: string; error?: string };


async function callbackUrl(formData: FormData) {
  const origin = (await headers()).get("origin") ?? "http://localhost:3000";
  const next = safeNext(formData.get("next"));
  return `${origin}/auth/callback${next === "/" ? "" : `?next=${encodeURIComponent(next)}`}`;
}

export async function signInWithGoogle(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: await callbackUrl(formData) } });
  if (error || !data.url) return { error: "Google sign-in isn't working right now. Use your email instead." };
  redirect(data.url);
}

export async function sendSignInLink(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email.includes("@")) return { error: "Enter your email address." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: await callbackUrl(formData) } });
  if (error) return { error: error.message };
  return { sent: email };
}

// The code from the email, typed in. Works when the link opens in a different browser
// than the installed app.
export async function verifySignInCode(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim();
  const token = String(formData.get("code") ?? "").replace(/\D/g, "");
  if (token.length < 6) return { sent: email, error: "Type the code from the email." };
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error) return { sent: email, error: "That code didn't work. Check it, or send a new email." };
  redirect(safeNext(formData.get("next")));
}
