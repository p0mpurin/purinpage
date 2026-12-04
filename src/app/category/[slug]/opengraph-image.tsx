import { categorySummaries } from "@/lib/catalog";
import { OG_SIZE, renderCard } from "@/lib/og";

export const alt = "A WIRED/SYS section";
export const size = OG_SIZE;
export const contentType = "image/png";

export function generateStaticParams() {
  return categorySummaries.map((c) => ({ slug: c.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const category = categorySummaries.find((c) => c.slug === slug) ?? categorySummaries[0];
  return renderCard({
    eyebrow: category.romaji,
    title: category.title,
    deck: category.tagline,
    kanji: category.kanji,
    stat: slug === "favorites" ? "YOUR STARRED LINKS" : `${category.count} LINKS`,
    icon: category.icon,
  });
}
