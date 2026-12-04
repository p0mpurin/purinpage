import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "WIRED/SYS",
    short_name: "WIRED/SYS",
    description: "A personal link vault: hand-picked sites plus FMHY's starred picks.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f1f0ec",
    theme_color: "#121212",
    categories: ["entertainment", "utilities"],
    icons: [
      { src: "/app-icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/app-icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/app-icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Favorites", url: "/category/favorites" },
      { name: "Movies & TV", url: "/category/movies" },
      { name: "Anime", url: "/category/anime" },
    ],
  };
}
