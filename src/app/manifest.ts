import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SLASH Media Network", short_name: "SLASH", description: "Many Languages. One Voice.",
    start_url: "/", display: "standalone", background_color: "#ffffff", theme_color: "#FF3030",
    icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }],
  };
}
