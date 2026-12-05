import type { MetadataRoute } from "next";

// Lets phones and tablets install CoHab from the browser as an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CoHab",
    short_name: "CoHab",
    description: "Your home, shared.",
    start_url: "/",
    display: "standalone",
    background_color: "#f2f7f5",
    theme_color: "#1f7a72",
    icons: [
      { src: "/icon.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
