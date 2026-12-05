import type { Metadata, Viewport } from "next";
import "@fontsource-variable/lexend";
import "@fontsource/caveat/500.css";
import "./globals.css";
import { loadMe } from "@/lib/home";
import { supabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "CoHab",
  description: "Your home, shared, without it feeling like another chore.",
  appleWebApp: { title: "CoHab", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f7f5" },
    { media: "(prefers-color-scheme: dark)", color: "#101816" },
  ],
};

// Each person's color and text size apply everywhere they go in the app.
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { me } = supabaseConfigured ? await loadMe() : { me: null };
  return (
    <html lang="en" data-color={me?.color ?? "teal"} data-big={me?.big_text ? "true" : "false"}>
      <body>{children}</body>
    </html>
  );
}
