import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TradeMetrics",
    short_name: "TradeMetrics",
    display: "standalone",
    start_url: "/",
    background_color: "#f4f7f4",
    theme_color: "#059669",
    icons: [
      { src: "/icons/192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/maskable-512.png",
        sizes: "512x512",
        purpose: "maskable",
        type: "image/png",
      },
    ],
    shortcuts: [{ name: "Add trade", url: "/trades/new" }],
  };
}
