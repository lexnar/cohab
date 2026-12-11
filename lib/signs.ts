import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type Sign = {
  id: string;
  pet_id: string | null;
  kind: "sign" | "cue";
  meaning: string;
  origin: "asl" | "adapted" | "ours" | "gesture";
  asl_word: string;
  how: string;
  status: Status | null;
  media_path: string | null;
  media_kind: "photo" | "clip" | null;
  ref_url: string;
  position: number;
  created_by: string | null;
  updated_at: string;
};
export type Status = "learning" | "sometimes" | "home" | "anywhere";

export const ORIGINS: { id: Sign["origin"]; label: string; hint: string }[] = [
  { id: "asl", label: "ASL", hint: "The real ASL sign" },
  { id: "adapted", label: "ASL, our way", hint: "Based on ASL, changed so he can see it" },
  { id: "ours", label: "Made up", hint: "Ours, not ASL" },
  { id: "gesture", label: "Gesture", hint: "An everyday gesture, like a thumbs up" },
];
export const originLabel = (o: Sign["origin"]) => ORIGINS.find((x) => x.id === o)?.label ?? "";

// How well a pet knows it. "At home" vs "anywhere" matters: a sign known in the kitchen
// may not hold at the park yet.
export const STATUSES: { id: Status; label: string }[] = [
  { id: "learning", label: "Learning" },
  { id: "sometimes", label: "Sometimes" },
  { id: "home", label: "Knows it at home" },
  { id: "anywhere", label: "Knows it anywhere" },
];
export const statusLabel = (s: Status | null) => STATUSES.find((x) => x.id === s)?.label ?? "";

// Where to look a sign up. Signing Savvy's search always lands somewhere useful; Lifeprint
// (Dr. Bill Vicars) is searched through the web since its pages aren't all at a guessable address.
export function lookups(word: string) {
  const w = word.trim().toLowerCase();
  if (!w) return [];
  return [
    { label: "Signing Savvy", url: `https://www.signingsavvy.com/search/${encodeURIComponent(w)}` },
    { label: "Lifeprint", url: `https://www.google.com/search?q=${encodeURIComponent(`${w} sign site:lifeprint.com`)}` },
    { label: "Handspeak", url: `https://www.google.com/search?q=${encodeURIComponent(`${w} sign site:handspeak.com`)}` },
  ];
}

export const loadSigns = cache(async (homeId: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("signs")
    .select("id, pet_id, kind, meaning, origin, asl_word, how, status, media_path, media_kind, ref_url, position, created_by, updated_at")
    .eq("home_id", homeId)
    .order("position")
    .order("created_at");
  return (data ?? []) as Sign[];
});

// Signed links for the photos and clips, in one request.
export async function signMedia(signs: Pick<Sign, "media_path">[]) {
  const paths = [...new Set(signs.map((s) => s.media_path).filter((p): p is string => Boolean(p)))];
  if (!paths.length) return {} as Record<string, string>;
  const supabase = await createClient();
  const { data } = await supabase.storage.from("signs").createSignedUrls(paths, 3600);
  return Object.fromEntries((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl]));
}
