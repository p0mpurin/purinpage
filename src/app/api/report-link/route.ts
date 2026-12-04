import { NextResponse } from "next/server";
import { allCategoryLinks } from "@/lib/links";

/**
 * "This link is broken" reports from the ⚑ button. Each becomes a GitHub issue labelled
 * broken-link, with the result of a quick server-side check of the link.
 * Needs GITHUB_REPORT_TOKEN (fine-grained token, Issues: read & write on this repo).
 */

const REPO = process.env.GITHUB_REPORT_REPO || "p0mpurin/purinpage";
const TOKEN = process.env.GITHUB_REPORT_TOKEN;
const LABEL = "broken-link";

// Only links that are really on the site can be reported.
const KNOWN = new Map<string, { name: string; category: string }>();
for (const c of Object.values(allCategoryLinks)) {
  for (const l of c.links) KNOWN.set(l.url, { name: l.name, category: c.title });
}

// A small per-instance limit, enough to stop a single visitor flooding the issue list.
const recentByIp = new Map<string, number[]>();
const WINDOW_MS = 10 * 60_000;
const MAX_PER_WINDOW = 5;

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const hits = (recentByIp.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  hits.push(now);
  recentByIp.set(ip, hits);
  return hits.length > MAX_PER_WINDOW;
}

async function probe(url: string): Promise<string> {
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; WIRED-SYS link check)" },
    });
    return `responded with HTTP ${res.status}`;
  } catch (e) {
    const cause = e instanceof Error && e.cause instanceof Error ? ` (${e.cause.message})` : "";
    return `did not respond: ${e instanceof Error ? e.message : String(e)}${cause}`;
  }
}

function gh(path: string, init?: RequestInit) {
  return fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${TOKEN}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    },
  });
}

export async function POST(request: Request) {
  if (!TOKEN) {
    return NextResponse.json({ error: "Reporting isn't set up on this site yet." }, { status: 503 });
  }

  let url = "";
  try {
    url = String((await request.json())?.url ?? "");
  } catch {
    /* handled below */
  }
  const known = KNOWN.get(url);
  if (!known) return NextResponse.json({ error: "That link isn't on the site." }, { status: 400 });

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (rateLimited(ip)) {
    return NextResponse.json({ error: "Too many reports. Try again in a few minutes." }, { status: 429 });
  }

  const title = `Broken link: ${known.name} (${url})`;

  // Already reported and still open? Don't open another.
  const search = await gh(
    `/search/issues?q=${encodeURIComponent(`repo:${REPO} is:issue is:open label:${LABEL} in:title "${url}"`)}`,
  );
  if (search.ok) {
    const found = (await search.json()) as { total_count?: number };
    if (found.total_count) return NextResponse.json({ ok: true, duplicate: true });
  }

  const check = await probe(url);
  const body = [
    `Reported from the site's ⚑ button.`,
    "",
    `- **Link:** ${url}`,
    `- **Name:** ${known.name}`,
    `- **Section:** ${known.category}`,
    `- **Server check when reported:** ${check}`,
    "",
    "If it's gone for good, remove it from `src/lib/links.ts` (hand-picked) — FMHY links drop off by themselves once the link check marks them dead.",
  ].join("\n");

  const created = await gh(`/repos/${REPO}/issues`, {
    method: "POST",
    body: JSON.stringify({ title, body, labels: [LABEL] }),
  });
  if (!created.ok) {
    return NextResponse.json({ error: "Couldn't file the report. Try again later." }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
