/**
 * Browser pass, run after the quick check. Opens links in a real headless browser to:
 *
 * 1. Settle links the quick check couldn't judge (bot walls, slow sites). Ones that load, or
 *    sit behind a Cloudflare / DDoS-Guard check page, are recorded as `browserOk` (green dot).
 * 2. Audit every hand-picked link, which FMHY doesn't maintain. A site can answer a quick check
 *    and still be dead: a parked domain, an empty shell, or a Cloudflare page saying the server
 *    behind it is down. Each such result is a strike in `browserStrikes`; two runs in a row and
 *    the link joins `dead` (hidden from the site). A clean run clears it.
 *
 * Network blocks (timeouts, "unavailable for legal reasons") never count: they depend on where
 * the check runs. Redirects to a new domain are logged for a person to review, not changed.
 *
 * Usage (from purinpage/, after `npm run check-health`):  npm run check-unsure
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser } from "playwright";
import { allCategoryLinks } from "../src/lib/links";

const HEALTH_PATH = join(process.cwd(), "src", "lib", "link-health.json");
const CONCURRENCY = 6;
const TIMEOUT_MS = 25_000;
const SETTLE_MS = 3_000;
const STRIKES_TO_DEAD = 2;
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
/** Titles of bot-check pages: the site behind them exists and answers. */
const GUARD_TITLE = /just a moment|attention required|ddos-guard|checking your browser|verify(ing)? (you are human|your browser)|please wait/i;
/** Wording of parked, expired or suspended domains. */
const PARKED =
  /domain (is|may be) for sale|buy this domain|this domain is parked|parked (free|domain)|domain has expired|account (has been )?suspended|site (is )?(not|no longer) available/i;

type Health = {
  checkedAt: string | null;
  dead: string[];
  unsure: string[];
  strikes?: Record<string, number>;
  browserOk?: string[];
  browserStrikes?: Record<string, number>;
};

type Verdict = { kind: "ok" | "guarded" | "broken" | "unknown"; why: string; movedTo?: string };

const bareHost = (u: string) => new URL(u).hostname.replace(/^(www\d*|ww\d*|wvv)\./, "");

async function inspect(browser: Browser, url: string): Promise<Verdict> {
  const context = await browser.newContext({ userAgent: UA, locale: "en-US", ignoreHTTPSErrors: true });
  const page = await context.newPage();
  try {
    const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: TIMEOUT_MS });
    await page.waitForTimeout(SETTLE_MS);
    const status = res?.status() ?? 0;
    const title = (await page.title().catch(() => "")).trim();
    const text = (await page.evaluate(() => document.body?.innerText ?? "").catch(() => "")).replace(/\s+/g, " ").trim();
    const finalHost = bareHost(page.url());
    const movedTo = finalHost !== bareHost(url) ? finalHost : undefined;

    if (GUARD_TITLE.test(title)) return { kind: "guarded", why: `check page (${status})`, movedTo };
    // Cloudflare answering for a server that is down: 521 down, 522 timed out, 523 unreachable…
    if (status >= 520 && status <= 527) return { kind: "broken", why: `server behind Cloudflare is down (${status})` };
    if (PARKED.test(title) || PARKED.test(text.slice(0, 3000))) return { kind: "broken", why: "parked or suspended domain" };
    if (status > 0 && status < 400 && text.length < 50 && (!title || /^redirecting/i.test(title))) {
      return { kind: "broken", why: "empty page" };
    }
    if (status > 0 && status < 400) return { kind: "ok", why: `HTTP ${status}`, movedTo };
    return { kind: "unknown", why: `HTTP ${status}` };
  } catch (e) {
    return { kind: "unknown", why: e instanceof Error ? e.message.split("\n")[0] : String(e) };
  } finally {
    await context.close();
  }
}

async function main() {
  const health = JSON.parse(readFileSync(HEALTH_PATH, "utf-8")) as Health;
  const unsure = health.unsure.filter((u) => !new URL(u).hostname.endsWith(".onion"));
  const picks = new Set(
    Object.values(allCategoryLinks).flatMap((c) => c.links.filter((l) => !l.section).map((l) => l.url)),
  );
  const targets = [...new Set([...unsure, ...picks])];
  console.log(`Opening ${targets.length} links in a headless browser (${unsure.length} unsure, ${picks.size} hand-picked)…`);

  const browser = await chromium.launch();
  const results = new Map<string, Verdict>();
  let next = 0;
  async function worker() {
    while (next < targets.length) {
      const url = targets[next++];
      const v = await inspect(browser, url);
      results.set(url, v);
      console.log(`${v.kind.padEnd(8)} ${url}  ${v.why}${v.movedTo ? `  → now ${v.movedTo}` : ""}`);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  await browser.close();

  // 1. Unsure links a real browser can open.
  health.browserOk = unsure.filter((u) => ["ok", "guarded"].includes(results.get(u)?.kind ?? "")).sort();

  // 2. Strikes for hand-picked links that are broken in ways a quick check can't see.
  const previous = health.browserStrikes ?? {};
  const strikes: Record<string, number> = {};
  for (const url of picks) {
    const kind = results.get(url)?.kind;
    if (kind === "broken") strikes[url] = (previous[url] ?? 0) + 1;
    else if (kind === "unknown" && previous[url]) strikes[url] = previous[url]; // can't tell this time: keep, don't add
  }
  const fetchDead = new Set(
    Object.entries(health.strikes ?? {})
      .filter(([, n]) => n >= STRIKES_TO_DEAD)
      .map(([u]) => u),
  );
  const browserDead = Object.entries(strikes)
    .filter(([, n]) => n >= STRIKES_TO_DEAD)
    .map(([u]) => u);
  health.dead = [...new Set([...fetchDead, ...browserDead])].sort();
  health.browserStrikes = Object.fromEntries(Object.entries(strikes).sort(([a], [b]) => a.localeCompare(b)));

  writeFileSync(HEALTH_PATH, JSON.stringify(health, null, 1), "utf-8");

  const moved = [...picks].filter((u) => results.get(u)?.movedTo && results.get(u)?.kind === "ok");
  console.log(`\n${health.browserOk.length} of ${unsure.length} unsure links open in a real browser.`);
  console.log(`${Object.keys(strikes).length} hand-picked links look broken (${browserDead.length} on their second strike, now hidden).`);
  if (moved.length) {
    console.log(`\nHand-picked links that now redirect elsewhere (review and update by hand):`);
    for (const u of moved) console.log(`  ${u}  → ${results.get(u)?.movedTo}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
