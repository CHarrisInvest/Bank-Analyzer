/**
 * Opens the Markets map against the real data assets, saves screenshots for a person to look
 * over, and measures how smoothly it moves: the frames the browser draws each second while the
 * map is dragged and zoomed. Start the app first (`pnpm --filter @denovo/web dev`).
 *
 *   pnpm --filter @denovo/web exec tsx e2e/map-look.ts <output folder> [base url] [headed]
 *
 * With `headed` a browser window is opened and the machine's graphics card draws the map, which
 * is what a player has; without it the browser draws in software and the figure is a floor.
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'map-shots');
const base = process.argv[3] ?? 'http://localhost:5173/game/de-novo/';
const headed = process.argv[4] === 'headed';
mkdirSync(out, { recursive: true });

let browser;
for (const channel of ['msedge', 'chrome'] as const) {
  try {
    browser = await chromium.launch({ channel, headless: !headed });
    break;
  } catch {
    // Try the next browser.
  }
}
if (!browser) {
  console.error('map-look: no Edge or Chrome found on this machine.');
  process.exit(1);
}
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
await context.addInitScript(() => localStorage.setItem('de-novo.display', JSON.stringify({ theme: 'vault', density: 'comfortable' })));
const page = await context.newPage();
const problems: string[] = [];
page.on('console', (message) => {
  if (message.type() === 'error') problems.push(message.text());
});
page.on('pageerror', (error) => problems.push(String(error)));

let n = 0;
const shot = async (name: string) => {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  n += 1;
  const file = resolve(out, `${String(n).padStart(2, '0')}-${name}.png`);
  await page.screenshot({ path: file });
  console.log(file);
};
const next = () => page.getByRole('button', { name: /^Next:/ }).click();

await page.goto(base);
await page.getByRole('button', { name: 'Found a new bank' }).click();
await page.getByRole('heading', { name: 'When and how you will run it' }).waitFor();
for (let i = 0; i < 6; i++) await next();
await page.getByRole('button', { name: 'Open the bank' }).click();
await page.getByRole('button', { name: /^Begin/ }).click();
await page.getByRole('button', { name: 'Continue', exact: true }).click();
await page.getByRole('banner').getByText('Saved', { exact: true }).waitFor({ timeout: 60_000 });

await page.goto(`${base}#/play/markets/map`);
const map = page.getByRole('img', { name: /^Map of counties/ });
await map.waitFor({ timeout: 20_000 }).catch(async (error: unknown) => {
  await shot('map-not-shown');
  console.log(`The map did not appear at ${page.url()}. ${problems.join(' | ')}`);
  throw error;
});
await map.locator('canvas').first().waitFor({ state: 'attached', timeout: 20_000 }).catch(async (error: unknown) => {
  await shot('map-no-canvas');
  console.log(`The map drew nothing. ${problems.join(' | ')} Inside it: ${await map.innerHTML()}`);
  throw error;
});
await shot('map-deposits');

// Frames drawn each second while the map is zoomed in and dragged about.
const box = await map.boundingBox();
if (!box) throw new Error('the map has no box');
const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
// Given as text: a function with a named helper inside it does not survive the trip into the page.
await page.evaluate(`
  window.__frames = [];
  window.__count = true;
  requestAnimationFrame(function tick(now) {
    window.__frames.push(now);
    if (window.__count) requestAnimationFrame(tick);
  });
`);
await page.mouse.move(centre.x, centre.y);
for (let i = 0; i < 12; i++) {
  await page.mouse.wheel(0, -240);
  await page.waitForTimeout(60);
}
await page.mouse.down();
for (let i = 0; i < 90; i++) await page.mouse.move(centre.x + Math.sin(i / 8) * 260, centre.y + Math.cos(i / 6) * 160, { steps: 2 });
await page.mouse.up();
for (let i = 0; i < 12; i++) {
  await page.mouse.wheel(0, 240);
  await page.waitForTimeout(60);
}
const frames = await page.evaluate(() => {
  const w = window as unknown as { __frames: number[]; __count: boolean };
  w.__count = false;
  return w.__frames;
});
const gaps = frames.slice(1).map((time, i) => time - (frames[i] as number)).sort((a, b) => a - b);
const seconds = ((frames.at(-1) ?? 0) - (frames[0] ?? 0)) / 1000;
const at = (q: number) => gaps[Math.min(gaps.length - 1, Math.floor(q * gaps.length))] ?? 0;
console.log(`Moving the map for ${seconds.toFixed(1)} seconds: ${(frames.length / seconds).toFixed(0)} frames a second on average; the middle frame took ${at(0.5).toFixed(1)} ms, the slowest in twenty ${at(0.95).toFixed(1)} ms, the slowest ${at(1).toFixed(1)} ms (${headed ? 'graphics card' : 'drawn in software, no window'}).`);
await shot('map-after-moving');

// A county under the pointer is named, and another figure reshades the map.
await page.mouse.move(centre.x + 40, centre.y + 20);
await shot('map-hover');
await page.getByRole('combobox', { name: 'Shade counties by' }).click();
await page.getByRole('option', { name: 'Credit union share' }).click();
await shot('map-credit-unions');
await page.mouse.click(centre.x - 120, centre.y - 40);
await page.getByRole('heading', { name: 'Who holds the deposits' }).scrollIntoViewIfNeeded();
await shot('map-county');

console.log(problems.length === 0 ? 'No errors in the page.' : `Errors in the page:\n  ${problems.join('\n  ')}`);
await browser.close();
