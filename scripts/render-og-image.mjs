// Renders scripts/og-image.html to public/og-image.png (1200x630) for link previews.
// Usage: node scripts/render-og-image.mjs (needs Playwright + Chromium available)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const dir = path.dirname(fileURLToPath(import.meta.url));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto('file://' + path.join(dir, 'og-image.html'));
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: path.join(dir, '..', 'public', 'og-image.png') });
await browser.close();
