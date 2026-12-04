/**
 * Second pass for links the quick check couldn't judge (bot walls, slow sites, odd errors).
 * Opens each one in a real headless browser. Sites that load, or that sit behind a
 * Cloudflare / DDoS-Guard check page (so the domain is clearly alive), are recorded in
 * link-health.json as `browserOk` and get a green dot on the site.
 *
 * Usage (from purinpage/, after `npm run check-health`):  npm run check-unsure
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser } from "playwright";

const HEALTH_PATH = join(process.cwd(), "src", "lib", "link-health.json");
const CONCURRENCY = 6;
const TIMEOUT_MS = 25_000;
const SETTLE_MS = 2_500;
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
/** Titles of bot-check pages: the site behind them exists and answers. */
const GUARD_TITLE = /just a moment|attention required|ddos-guard|checking your browser|verify you are human|please wait/i;

type Health = { checkedAt: string | null; dead: string[]; unsure: string[]; strikes?: Record<string, number>; browserOk?: string[] };

async function opens(browser: Browser, url: string): Promise<{ ok: boolean; why: string }> {
  const context = await browser.newContext({ userAgent: UA, locale: "en-US", ignoreHTTPSErrors: true });
  const page = await context.newPage();
  try {
    const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: TIMEOUT_MS });
    await page.waitForTimeout(SETTLE_MS);
    const title = await page.title().catch(() => "");
    const status = res?.status() ?? 0;
    if (GUARD_TITLE.test(title)) return { ok: true, why: `guarded (${status})` };
    if (status > 0 && status < 400) return { ok: true, why: `HTTP ${status}` };
    return { ok: false, why: `HTTP ${status}` };
  } catch (e) {
    return { ok: false, why: e instanceof Error ? e.message.split("\n")[0] : String(e) };
  } finally {
    await context.close();
  }
}

async function main() {
  const health = JSON.parse(readFileSync(HEALTH_PATH, "utf-8")) as Health;
  const targets = health.unsure.filter((u) => !new URL(u).hostname.endsWith(".onion"));
  console.log(`Opening ${targets.length} unsure links in a headless browser…`);

  const browser = await chromium.launch();
  const ok: string[] = [];
  let next = 0;
  async function worker() {
    while (next < targets.length) {
      const url = targets[next++];
      const result = await opens(browser, url);
      if (result.ok) ok.push(url);
      console.log(`${result.ok ? "OK  " : "··  "} ${url}  ${result.why}`);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  await browser.close();

  health.browserOk = ok.sort();
  writeFileSync(HEALTH_PATH, JSON.stringify(health, null, 1), "utf-8");
  console.log(`\n${ok.length} of ${targets.length} open in a real browser; ${targets.length - ok.length} still unsure.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
