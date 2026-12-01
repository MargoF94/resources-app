// "Save a copy", step 1: opens the page in Chrome and saves it as a web archive (.mhtml) with
// its pictures and styles, plus a note of its title and address, in OUT_DIR.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { PAGE_URL, OUT_DIR } = process.env;
const MAX_BYTES = 25 * 1024 * 1024;

function stop(message) {
  console.error(message);
  process.exit(1);
}

let url;
try {
  url = new URL(PAGE_URL);
} catch {
  stop('This is not a web address.');
}
if (url.protocol !== 'https:' && url.protocol !== 'http:') stop('Only web pages (http or https) can be saved.');

let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
} catch {
  browser = await chromium.launch();
}
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-US' });
const page = await context.newPage();
const res = await page.goto(url.href, { waitUntil: 'load', timeout: 90_000 });
const finalUrl = page.url();
if (/(^|\.)accounts\.google\.com$|^login\.|(^|\.)okta\.com$|(^|\.)login\.salesforce\.com$/.test(new URL(finalUrl).hostname)) {
  stop('The page asks to sign in, so GitHub can’t see it. Save it yourself with SingleFile and upload the file.');
}
if (res && res.status() >= 400) stop(`The site answered ${res.status()}.`);
await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
// Scroll through the page, so pictures that only load when they come into view are there too.
await page.evaluate(async () => {
  for (let y = 0; y < Math.min(document.body.scrollHeight, 40_000); y += 800) {
    window.scrollTo(0, y);
    await new Promise((r) => setTimeout(r, 150));
  }
  window.scrollTo(0, 0);
});
await page.waitForTimeout(1500);
const cdp = await context.newCDPSession(page);
const { data } = await cdp.send('Page.captureSnapshot', { format: 'mhtml' });
const size = Buffer.byteLength(data);
if (size > MAX_BYTES) stop(`The page is ${(size / 1024 / 1024).toFixed(1)} MB, over the 25 MB a saved copy can be.`);
writeFileSync(join(OUT_DIR, 'page.mhtml'), data);
writeFileSync(join(OUT_DIR, 'meta.json'), JSON.stringify({ title: await page.title(), finalUrl, savedAt: new Date().toISOString(), size }));
console.log(`Saved ${finalUrl} (${(size / 1024).toFixed(0)} KB).`);
await browser.close();
