import { ImageResponse } from "next/og";

/** The installed-app icon: a pink 線 ("wire") on ink, sized to sit inside Android's maskable safe zone. */

async function loadKanjiFont(): Promise<ArrayBuffer> {
  const css = await (
    await fetch("https://fonts.googleapis.com/css2?family=Noto+Serif+JP:wght@900&text=%E7%B7%9A")
  ).text();
  const src = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/);
  if (!src) throw new Error("Icon font not found");
  return (await fetch(src[1])).arrayBuffer();
}

export async function renderAppIcon(size: number) {
  const font = await loadKanjiFont();
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#121212",
          color: "#ff2f74",
          fontFamily: "JP",
          fontSize: Math.round(size * 0.56),
          lineHeight: 1,
        }}
      >
        線
      </div>
    ),
    { width: size, height: size, fonts: [{ name: "JP", data: font, style: "normal" }] },
  );
}
