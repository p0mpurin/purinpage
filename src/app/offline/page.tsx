import Link from "next/link";
import PageHead from "@/components/zine/PageHead";

export const metadata = { title: "Offline · WIRED/SYS" };

export default function OfflinePage() {
  return (
    <main className="z-page">
      <div className="z-wrap z-pad">
        <PageHead
          kanji="圏外"
          romaji="Kengai / Out of range"
          title="You're offline"
          deck="This page wasn't saved for offline use. Your favorites and the contents still open, and the links inside need a connection."
        />
        <section className="z-soon">
          <div className="z-btn-row">
            <Link href="/category/favorites" className="z-btn">
              Your favorites
            </Link>
            <Link href="/" className="z-btn ghost">
              Contents
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
