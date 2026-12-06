import type { MetadataRoute } from "next";

// Lets phones and tablets install CoHab from the browser as an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "CoHab",
    short_name: "CoHab",
    description: "Your home, shared.",
    start_url: "/",
    display: "standalone",
    background_color: "#f3ebd6",
    theme_color: "#f3ebd6",
    icons: [
      { src: "/icon-v2.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-v2.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
