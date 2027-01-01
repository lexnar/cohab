import type { MetadataRoute } from "next";
import { loadMe } from "@/lib/home";
import { supabaseConfigured } from "@/lib/supabase/env";
import { themeOf } from "@/lib/themes";

// Lets phones and tablets install CoHab from the browser as an app. Android colours the
// installed app's system bars from this, so it follows the person's theme and light/dark choice.
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { me } = supabaseConfigured ? await loadMe().catch(() => ({ me: null })) : { me: null };
  const t = themeOf(me?.color);
  const bar = me?.mode === "dark" ? t.dark.bg : me?.mode === "light" ? t.light.bg : "#f3ebd6";
  return {
    id: "/",
    name: "CoHab",
    short_name: "CoHab",
    description: "Your home, shared.",
    start_url: "/",
    display: "standalone",
    background_color: bar,
    theme_color: bar,
    icons: [
      { src: "/icon-v2.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-v2.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
