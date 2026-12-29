/** inventory.mjs TREE LOOK OUT: the pictures the visual tests have just made beside those committed: how many, of which theme, density and window, which are new and which are gone; and contact sheets of them all in OUT, to be looked at. */
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const [tree, look, out] = process.argv.slice(2), web = resolve(tree, 'apps/web'), { chromium } = createRequire(resolve(web, 'package.json'))('@playwright/test');
const list = (dir) => readdirSync(dir).filter((name) => name.endsWith('.png')).sort(), now = list(look), old = list(resolve(web, 'e2e/snapshots'));
const tally = new Map();
for (const name of now) { const bytes = readFileSync(resolve(look, name)), [theme, density] = name.split('-'), key = `${theme} ${density} ${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`; tally.set(key, (tally.get(key) ?? 0) + 1); }
console.log(`PLAY pictures asked for now ${now.length}, committed ${old.length}, committed and still asked for ${old.filter((name) => now.includes(name)).length}`);
for (const [key, count] of [...tally].sort()) console.log(`PLAY ${key}: ${count}`);
for (const name of old.filter((one) => !now.includes(one))) console.log(`PLAY committed and asked for no more: ${name}`);
const fresh = now.filter((name) => !old.includes(name) && name.startsWith('vault-')).map((name) => name.slice(6, -4));
for (let i = 0; i < fresh.length; i += 12) console.log(`PLAY new, both themes: ${fresh.slice(i, i + 12).join(' ')}`);
const odd = now.map((name) => name.replace(/^(vault|ledger)-/, '')).filter((name, _, all) => all.filter((one) => one === name).length !== 2);
if (odd.length) console.log(`BAD in one theme alone: ${[...new Set(odd)].join(' ')}`);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}), EACH = 20;
for (let i = 0; i < now.length; i += EACH) {
  const page = await browser.newPage({ viewport: { width: 2600, height: 800 } });
  await page.setContent(`<body style="margin:0;font:12px sans-serif;display:grid;grid-template-columns:repeat(5,520px)">${now.slice(i, i + EACH).map((name) => `<div>${name.slice(0, -4)}<br><img width="516" src="data:image/png;base64,${readFileSync(resolve(look, name)).toString('base64')}"></div>`).join('')}</body>`);
  await page.waitForFunction(() => [...document.images].every((one) => one.complete));
  await page.screenshot({ path: resolve(out, `sheet-${String(i / EACH + 1).padStart(2, '0')}.jpg`), type: 'jpeg', quality: 72, fullPage: true });
  await page.close();
}
await browser.close();
process.exit(odd.length ? 1 : 0);
