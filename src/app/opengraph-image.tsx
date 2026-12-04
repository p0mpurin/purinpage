import { SECTION_COUNT, TOTAL_LINKS } from "@/lib/catalog";
import { OG_SIZE, renderCard } from "@/lib/og";

export const alt = "WIRED/SYS: Free Media Vault";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return renderCard({
    eyebrow: "Muryō no hōko",
    title: "Free Media Vault",
    deck: "A personal link vault: hand-picked sites plus FMHY's starred picks.",
    kanji: "無料宝庫",
    stat: `${TOTAL_LINKS.toLocaleString("en")} LINKS · ${SECTION_COUNT} SECTIONS`,
    icon: "/icons/movies.jpg",
  });
}
