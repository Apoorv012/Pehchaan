/**
 * npm run inspiration:capture: screenshot the first screen (and a bit) of every site in
 * inspiration/sources.json into public/inspiration/<id>.jpg. Skips ones already captured
 * unless --force. Run once; the images are committed so the app never browses at runtime.
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

type Source = { id: string; url: string; categories: string[] };
const { sources } = JSON.parse(readFileSync("inspiration/sources.json", "utf8")) as { sources: Source[] };
const OUT = join("public", "inspiration");
const force = process.argv.includes("--force");
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",");

// Cookie banners and newsletter popups would dominate the screenshot: hide the usual suspects.
const HIDE_OVERLAYS = `
  for (const el of document.querySelectorAll('body *')) {
    const s = getComputedStyle(el);
    if ((s.position === 'fixed' || s.position === 'sticky') && el.getBoundingClientRect().top > 120) el.style.setProperty('display', 'none', 'important');
    if (/cookie|consent|gdpr|newsletter|popup|modal|onetrust|klaviyo/i.test(el.id + ' ' + el.className) && s.position === 'fixed') el.style.setProperty('display', 'none', 'important');
  }
  document.documentElement.style.overflow = 'auto'; document.body.style.overflow = 'auto';
`;

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 1500 }, deviceScaleFactor: 1, locale: "en-IN", userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36" });
  let ok = 0;
  const failed: string[] = [];
  for (const s of sources) {
    if (!s.url) continue; // a design shot added as an image: nothing to capture
    if (only && !only.includes(s.id)) continue;
    const file = join(OUT, `${s.id}.jpg`);
    if (existsSync(file) && !force) {
      ok++;
      continue;
    }
    const page = await context.newPage();
    try {
      await page.goto(s.url, { waitUntil: "domcontentloaded", timeout: 30_000 });
      await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => {});
      await page.keyboard.press("Escape").catch(() => {});
      await page.waitForTimeout(1500);
      await page.evaluate(HIDE_OVERLAYS).catch(() => {});
      await page.screenshot({ path: file, type: "jpeg", quality: 62, clip: { x: 0, y: 0, width: 1280, height: 1500 } });
      ok++;
      console.log(`  ✓ ${s.id}`);
    } catch (e) {
      failed.push(s.id);
      console.log(`  ✗ ${s.id}: ${(e as Error).message.split("\n")[0]}`);
    } finally {
      await page.close();
    }
  }
  await browser.close();
  console.log(`Captured ${ok}/${sources.length}.${failed.length ? ` Failed: ${failed.join(", ")} (edit sources.json or retry with --only=...)` : ""}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
