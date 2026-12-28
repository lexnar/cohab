import { InAppNote } from "@/components/in-app-note";
import type { Metadata, Viewport } from "next";
import "@fontsource-variable/lexend";
import "@fontsource/caveat/500.css";
import "@fontsource/patrick-hand/400.css";
import { cookies } from "next/headers";
import "./globals.css";
import { loadMe } from "@/lib/home";
import { supabaseConfigured } from "@/lib/supabase/env";
import { themeOf } from "@/lib/themes";

export const metadata: Metadata = {
  title: "CoHab",
  description: "Your home, shared, without it feeling like another chore.",
  appleWebApp: { title: "CoHab", statusBarStyle: "default" },
};

// The phone's status bar takes the person's theme too.
export async function generateViewport(): Promise<Viewport> {
  const { me } = supabaseConfigured ? await loadMe() : { me: null };
  const t = themeOf(me?.color);
  const mode = me?.mode ?? "auto";
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor:
      mode === "auto"
        ? [
            { media: "(prefers-color-scheme: light)", color: t.light.bg },
            { media: "(prefers-color-scheme: dark)", color: t.dark.bg },
          ]
        : mode === "dark"
          ? t.dark.bg
          : t.light.bg,
  };
}

// Each person's theme, light/dark choice and text size apply everywhere they go in the app.
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { me } = supabaseConfigured ? await loadMe() : { me: null };
  const cozy = (await cookies()).get("cohab-beta")?.value === "1";
  return (
    <html lang="en" data-color={themeOf(me?.color).v} data-theme={me?.mode && me.mode !== "auto" ? me.mode : undefined} data-big={me?.big_text ? "true" : "false"} data-cozy={cozy ? "true" : undefined}>
      <body>
        <InAppNote />
        {children}
      </body>
    </html>
  );
}
