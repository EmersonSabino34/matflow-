import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MATFLOW",
    short_name: "MATFLOW",
    description: "Gestão, comunidade e celebração para academias de artes marciais.",
    start_url: "/app",
    display: "standalone",
    background_color: "#08090d",
    theme_color: "#08090d",
    lang: "pt-BR",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
