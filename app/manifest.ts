import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Açaí da Casa",
    short_name: "Açaí",
    start_url: "/",
    display: "standalone",
    background_color: "#f3f2f6",
    theme_color: "#6d28d9",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
