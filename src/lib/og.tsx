import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/** Share-preview cards (Discord, iMessage, X…) drawn in the zine style. */

export const OG_SIZE = { width: 1200, height: 630 };

const PAPER = "#f1f0ec";
const INK = "#121212";
const INK2 = "#57544f";
const HOT = "#ff2f74";

/** Google Fonts serves a tiny font file holding only the characters asked for. */
async function loadGoogleFont(family: string, text: string): Promise<ArrayBuffer> {
  const url = `https://fonts.googleapis.com/css2?family=${family}&text=${encodeURIComponent(text)}`;
  const css = await (await fetch(url)).text();
  const src = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/);
  if (!src) throw new Error(`No font file found for ${family}`);
  const res = await fetch(src[1]);
  if (!res.ok) throw new Error(`Font download failed for ${family}`);
  return res.arrayBuffer();
}

/** Local /icons/… files are inlined; remote images are passed through by URL. */
async function imageSrc(icon: string): Promise<string> {
  if (!icon.startsWith("/")) return icon;
  const bytes = await readFile(join(process.cwd(), "public", icon));
  const type = icon.endsWith(".png") ? "image/png" : "image/jpeg";
  return `data:${type};base64,${bytes.toString("base64")}`;
}

type CardProps = {
  eyebrow: string;
  title: string;
  deck: string;
  kanji: string;
  stat: string;
  icon: string;
};

export async function renderCard({ eyebrow, title, deck, kanji, stat, icon }: CardProps) {
  const display = `WIRED/SYS ${eyebrow} ${title} ${stat}`.toUpperCase();
  const [anton, serif, jp, photo] = await Promise.all([
    loadGoogleFont("Anton", display),
    loadGoogleFont("Newsreader:ital@1", deck),
    loadGoogleFont("Noto+Serif+JP:wght@900", kanji),
    imageSrc(icon),
  ]);
  const titleSize = title.length > 14 ? 92 : title.length > 9 ? 112 : 136;

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: PAPER, color: INK }}>
        <div style={{ display: "flex", position: "relative", width: 500, height: "100%", borderRight: `8px solid ${INK}` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="" width={500} height={630} style={{ objectFit: "cover", width: 500, height: 630 }} />
          <div
            style={{
              position: "absolute",
              right: -62,
              top: 70,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              fontFamily: "JP",
              fontSize: 110,
              lineHeight: 1,
              color: HOT,
            }}
          >
            {[...kanji].slice(0, 4).map((ch, i) => (
              <span key={i}>{ch}</span>
            ))}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            flex: 1,
            padding: "52px 56px 48px 96px",
          }}
        >
          <div style={{ display: "flex", fontFamily: "Anton", fontSize: 40, letterSpacing: 2 }}>
            WIRED<span style={{ color: HOT }}>/</span>SYS
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontFamily: "Anton", fontSize: 24, letterSpacing: 4, color: HOT, textTransform: "uppercase" }}>
              {eyebrow}
            </div>
            <div style={{ fontFamily: "Anton", fontSize: titleSize, lineHeight: 0.92, textTransform: "uppercase" }}>
              {title}
            </div>
            <div style={{ marginTop: 18, fontFamily: "Serif", fontStyle: "italic", fontSize: 32, lineHeight: 1.25, color: INK2 }}>
              {deck}
            </div>
          </div>
          <div
            style={{
              display: "flex",
              alignSelf: "flex-start",
              padding: "10px 18px",
              background: INK,
              color: PAPER,
              fontFamily: "Anton",
              fontSize: 30,
              letterSpacing: 1,
            }}
          >
            {stat}
          </div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: "Anton", data: anton, style: "normal" },
        { name: "Serif", data: serif, style: "italic" },
        { name: "JP", data: jp, style: "normal" },
      ],
    },
  );
}
