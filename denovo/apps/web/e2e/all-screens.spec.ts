import { expect, test, type Page } from '@playwright/test';
import { openBusinesses } from './business-saves';
import { cutHeadings, goTo, PAGES, settled, textAt, tooWide } from './every-screen';
import { faults } from './looks';
import { fixtureAssets, next, prepare, walkPage } from './support';
import { openOn } from './loan-saves';
import { listed } from '../test/listed-game';
import { buildMarketFixtureData } from '../test/fixture-data';

/**
 * Every screen of the game, one after another, held to what 19 §§1.6, 1.7, 8, 10 and 11 ask of each: in both themes the ink is dark enough for its ground,
 * on the page, in its charts and where a row is chosen; what a color says is said by a sign, an arrow or a word too; a chart has its figures as a table that
 * the keyboard opens; nothing moves for a reader who asked for stillness; every control has a name and can be reached; and nothing is cut, parted or wider
 * than the window with the text doubled or in the other two densities.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

/** What of a page `faults` leaves out: the ink of its drawn charts and of chosen rows, marks told by color alone, and charts without their table. */
async function drawnFaults(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found = new Set<string>(), root = document.querySelector<HTMLElement>('main') ?? document.body;
    const say = (el: Element) => `"${(el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)}"`;
    // A mixed color is told in shares of one, any other in steps of 255.
    const parse = (color: string) => { const [r = 0, g = 0, b = 0, a = 1] = (color.match(/[\d.]+/g) ?? []).map(Number), most = color.startsWith('color(') ? 255 : 1; return { r: r * most, g: g * most, b: b * most, a }; };
    type Color = ReturnType<typeof parse>;
    const over = (top: Color, under: Color): Color => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
    const light = ({ r, g, b }: Color) => { const [x = 0, y = 0, z = 0] = [r, g, b].map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * x + 0.7152 * y + 0.0722 * z; };
    const contrast = (a: Color, b: Color) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    /** The ground something stands on, with the washes laid over it: a wash is a gradient from a color to itself. */
    const groundOf = (el: Element): Color | null => {
      const layers: Color[] = [];
      for (let at: Element | null = el; at; at = at.parentElement) {
        const style = getComputedStyle(at), washes = style.backgroundImage === 'none' ? [] : [...style.backgroundImage.matchAll(/linear-gradient\((rgba?\([^)]*\)), (rgba?\([^)]*\))\)/g)];
        if (style.backgroundImage !== 'none' && (washes.length === 0 || washes.some((wash) => wash[1] !== wash[2]))) return null;
        layers.push(...washes.map((wash) => parse(wash[1] ?? '')), parse(style.backgroundColor));
        if ((layers.at(-1)?.a ?? 0) >= 1) break;
      }
      return layers.reduceRight((under, top) => over(top, under), parse('rgb(255, 255, 255)'));
    };
    // The words and figures of a drawn chart, and of whatever is chosen: text against its ground.
    for (const el of root.querySelectorAll('svg text, [aria-selected="true"], [aria-selected="true"] *')) {
      if (![...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) || !el.checkVisibility()) continue;
      const ground = groundOf(el), style = getComputedStyle(el);
      if (!ground) { found.add(`${say(el)} stands on a ground that cannot be told`); continue; }
      const ratio = contrast(over(parse(el instanceof SVGElement ? style.fill : style.color), ground), ground);
      if (ratio < 4.495) found.add(`${say(el)} in a chart or a chosen row has a contrast of ${ratio.toFixed(2)}`);
    }
    // The marks of a legend and the lines and bars of a chart: 3 to 1.
    for (const el of root.querySelectorAll('figure svg path, figure svg rect, figure svg circle, figure [aria-label="Series"] li > span:first-child')) {
      if (!el.checkVisibility()) continue;
      const style = getComputedStyle(el), key = !(el instanceof SVGElement), color = parse(key ? style.color : style.fill === 'none' ? style.stroke : style.fill), ground = groundOf(key ? el : (el.closest('figure') ?? el));
      if (color.a < 1 || Number(style.opacity) < 1 || !ground || (!key && style.fill === 'none' && style.stroke === 'none')) continue;
      const ratio = contrast(color, ground);
      if (ratio < 2.995) found.add(`a mark of the chart "${el.closest('figure')?.getAttribute('aria-label') ?? ''}" has a contrast of ${ratio.toFixed(2)}`);
    }
    // A color that says good, bad or take care is said once more: by an arrow, a sign or a word beside it.
    const probe = document.createElement('i');
    root.append(probe);
    const told = new Set(['--positive', '--negative', '--caution'].map((name) => { probe.style.color = `var(${name})`; return getComputedStyle(probe).color; }));
    probe.remove();
    for (const el of root.querySelectorAll<HTMLElement>('*')) {
      const text = [...el.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent ?? '').join('').trim();
      if (!text || !el.checkVisibility() || !told.has(getComputedStyle(el).color)) continue;
      const line = el.closest('td, dd, li, p, [role="gridcell"], [role="rowheader"]') ?? el;
      if (!/[A-Za-z]{3}|[−+-]/.test(line.textContent ?? '') && !line.querySelector('svg')) found.add(`${say(line)} is told by its color alone`);
    }
    // What a chart draws stands in a table too, opened by a button of its own.
    for (const plot of root.querySelectorAll('.uplot, svg')) {
      if (plot.getAttribute('aria-hidden') === 'true' || !plot.checkVisibility()) continue;
      const figure = plot.closest('figure'), box = plot.getBoundingClientRect();
      if (!figure) { if (box.width > 120 && plot.closest('[role="img"]') === null) found.add('a drawing stands outside a chart, with no table'); continue; }
      const table = figure.querySelector('table');
      if (!table || table.querySelectorAll('tbody tr').length === 0 || table.querySelectorAll('thead th').length < 2) found.add(`the chart "${figure.getAttribute('aria-label') ?? ''}" has no table of its figures`);
      if (![...figure.querySelectorAll('button')].some((one) => one.textContent === 'Show data table' && one.tabIndex >= 0)) found.add(`the chart "${figure.getAttribute('aria-label') ?? ''}" has no button for its table`);
      if (figure.querySelector('[role="img"][tabindex="0"]')?.getAttribute('aria-label')?.trim() === '') found.add('a chart has no name');
    }
    // A part that the keyboard stops at to scroll it says what it is.
    for (const el of root.querySelectorAll<HTMLElement>('div[tabindex="0"]')) {
      const named = (el.getAttribute('aria-label') ?? '').trim() || (el.getAttribute('aria-labelledby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim();
      if (/auto|scroll/.test(getComputedStyle(el).overflowX) && (!named || !el.getAttribute('role'))) found.add(`${say(el)} is a stop without a name`);
    }
    for (const el of root.querySelectorAll('canvas, [role="img"]')) if (!(el.getAttribute('aria-label') ?? el.closest('[role="img"]')?.getAttribute('aria-label') ?? '').trim()) found.add(`a picture has no name: ${el.outerHTML.slice(0, 80)}`);
    return [...found];
  });
}

type Way = readonly ['vault' | 'ledger', 'comfortable' | 'compact' | 'touch'];
/** Each theme and each density, and of these the one that is read with the text doubled as well. */
const WAYS: readonly Way[] = [['vault', 'comfortable'], ['ledger', 'comfortable'], ['vault', 'compact'], ['ledger', 'touch']], isDoubled = ([theme, density]: Way) => theme === 'ledger' && density === 'comfortable';
/** Sets the display where the player does: tables and charts read the setting, and not the page's own mark of it. */
async function setDisplay(page: Page, [theme, density]: Way): Promise<void> {
  await goTo(page, 'settings/display');
  for (const name of [theme === 'vault' ? /^Vault/ : /^Ledger/, { comfortable: 'Comfortable', compact: 'Compact', touch: 'Touch' }[density]]) await page.getByRole('main').getByRole('radio', { name }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await expect(page.locator('html')).toHaveAttribute('data-density', density);
}

/** A fault of an older screen left as a finding, by its page and its words. One that is mended goes from here. */
const KNOWN: readonly (readonly [page: RegExp, fault: RegExp])[] = [
  [/^lending\/products, ledger, touch/, /^"Offer" runs out of its th$/],
];

/** What runs over the window. Outside a game the page scrolls as a whole, and a table may be wider than the column of text it stands in while the window has room. */
const over = (page: Page) => (page.url().includes('#/play/') ? tooWide(page) : page.evaluate(() => { const main = document.querySelector('main'); return main ? main.scrollWidth - main.clientWidth : 0; }));

/** One page as it is drawn now: every fault that can be measured. */
async function looked(page: Page, name: string, way: Way): Promise<void> {
  const told: string[] = [];
  // Clear of what was pressed last: a button under the pointer is drawn in another color.
  await page.mouse.move(2, 2);
  for (const size of isDoubled(way) ? (['100%', '200%'] as const) : (['100%'] as const)) {
    await textAt(page, size);
    const at = `${name}, ${way.join(', ')}${size === '200%' ? `, text at ${size}` : ''}`;
    const look = async () => {
      const found = [...(await faults(page)), ...(await drawnFaults(page)), ...((await over(page)) > 1 ? ['the page is wider than its window'] : [])];
      return found.filter((fault) => !KNOWN.some(([where, what]) => where.test(at) && what.test(fault)));
    };
    // A table says that it goes on past its edge once it has been measured: it has two seconds for it.
    const late = Date.now() + 2_000;
    let found = await look();
    while (found.length > 0 && Date.now() < late) { await page.waitForTimeout(150); found = await look(); }
    told.push(...found.map((fault) => `${at}: ${fault}`));
  }
  await textAt(page, '100%');
  expect.soft(told).toEqual([]);
}

/** The controls of a page and its first chart's table, by the keyboard. Gives how many charts it has. */
async function worked(page: Page, name: string): Promise<number> {
  await walkPage(page, name, false);
  // The first chart's table is opened and closed by the keyboard, and the focus stays on its button.
  const main = page.getByRole('main'), count = await main.getByRole('button', { name: 'Show data table' }).count();
  if (count > 0) {
    const named = (await main.locator('figure:has(button[aria-controls])').first().getAttribute('aria-label')) ?? '', figure = main.getByRole('figure', { name: named, exact: true }).first();
    await figure.getByRole('button', { name: 'Show data table' }).press('Enter');
    await expect(figure.getByRole('region', { name: `${named}, data table`, exact: true })).toBeVisible();
    await expect(figure.getByRole('button', { name: 'Show chart' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(figure.getByRole('button', { name: 'Show data table' })).toBeFocused();
  }
  return count;
}

const PARTS = 6, MORE = ['line/2', 'line/3', 'line/4', 'line/5', 'line/6', 'catalog?line=trust', 'start/treasury'].map((path) => `businesses/${path}`), ALL = [...PAGES, ...MORE];
/** The screens that draw a chart in this game: each was found with its table. */
const CHARTED: ReadonlySet<string> = new Set([
  'deposits/composition', 'treasury/rate-risk', 'lending/portfolio', 'economy/national', 'economy/rates', 'economy/consensus', 'economy/fed', 'plan/forecast',
  ...['line/2', 'line/3', 'line/4', 'line/5', 'line/6'].map((path) => `businesses/${path}`),
]);
for (let part = 0; part < PARTS; part++)
  test(`every screen in both themes, by eye and by keyboard, part ${String(part + 1)} of ${String(PARTS)}`, async ({ page }) => {
    test.setTimeout(240_000);
    await openBusinesses(page, 'partnered');
    const drawn: string[] = [], here = ALL.filter((_, i) => i % PARTS === part);
    for (const [i, way] of WAYS.entries()) {
      await setDisplay(page, way);
      for (const path of here) {
        await goTo(page, path);
        await looked(page, path, way);
        if (i === 0 && (await worked(page, path)) > 0) drawn.push(path);
      }
    }
    expect(drawn).toEqual(here.filter((path) => CHARTED.has(path)));
  });

test('every page of Corporate, Plan and Reports of a listed bank in both themes, by eye and by keyboard', async ({ page }) => {
  test.setTimeout(240_000);
  const { engine, game } = listed(await fixtureAssets(true));
  await openOn(page, buildMarketFixtureData(), engine, game);
  for (const [i, way] of WAYS.entries()) {
    await setDisplay(page, way);
    for (const path of ALL.filter((one) => /^(corporate|plan|reports|home)/.test(one))) {
      await goTo(page, path);
      await looked(page, path, way);
      if (i === 0) await worked(page, path);
    }
  }
});

test('no heading of any report of a listed bank is cut, whosever books it is of', async ({ page }) => {
  test.setTimeout(120_000);
  const { engine, game } = listed(await fixtureAssets(true));
  await openOn(page, buildMarketFixtureData(), engine, game);
  await goTo(page, 'reports/statements');
  const scope = page.getByLabel('Reporting scope', { exact: true }), pick = page.getByLabel('Statement', { exact: true }), values = (all: Element[]) => all.map((one) => (one as HTMLOptionElement).value);
  let seen = 0;
  for (const whose of await scope.locator('option').evaluateAll(values)) {
    await scope.selectOption(whose);
    await settled(page);
    for (const which of await pick.locator('option').evaluateAll(values)) {
      await pick.selectOption(which);
      await settled(page);
      seen += await page.getByRole('grid').count();
      expect.soft(await cutHeadings(page), `${whose}, ${which}`).toEqual([]);
    }
  }
  expect(seen).toBeGreaterThan(20);
});

test('each of these faults is told where it is made on purpose', async ({ page }) => {
  await openBusinesses(page, 'partnered');
  await goTo(page, 'economy/rates');
  expect(await drawnFaults(page)).toEqual([]);
  expect(await faults(page)).toEqual([]);
  await page.evaluate(() => {
    const main = document.querySelector('main > div:last-child'), chart = main?.querySelector('figure');
    if (!main || !chart) throw new Error('no chart on the page');
    const add = (html: string) => { main.insertAdjacentHTML('beforeend', html); };
    chart.querySelector('button')?.remove();
    chart.querySelector('tbody')?.replaceChildren();
    add('<figure aria-label="Made"><svg width="200" height="40"><text x="4" y="20" fill="var(--rule)">Faint</text><rect width="9" height="9" fill="var(--rule)"/></svg></figure>');
    add('<p style="color: var(--negative)">$12.50</p><p style="color: var(--negative)">−$13.50</p><p style="color: var(--rule)">Hard to read</p>');
    add('<table><tbody><tr aria-selected="true" style="background: linear-gradient(var(--selection), var(--selection)), var(--surface-1)"><td style="color: var(--rule)">Chosen</td></tr></tbody></table>');
    add('<div tabindex="0" style="overflow-x: auto">Nameless</div>');
    add('<div role="img" style="width: 9px; height: 9px"></div><p style="transition: color 1s">It moves</p>');
  });
  const told = [...(await faults(page)), ...(await drawnFaults(page))];
  for (const fault of [/^the chart ".+" has no table of its figures$/, /^the chart ".+" has no button for its table$/, /^"Faint" in a chart or a chosen row has a contrast of 1\.\d\d$/, /^a mark of the chart "Made" has a contrast of 1\.\d\d$/, /^"\$12\.50" is told by its color alone$/, /^"Hard to read" has a contrast of 1\.\d\d$/, /^"Chosen" in a chart or a chosen row has a contrast of 1\.\d\d$/, /^a picture has no name/, /^"Nameless" is a stop without a name$/, /^p "It moves" moves$/])
    expect(told.filter((one) => fault.test(one)), String(fault)).not.toEqual([]);
  expect(told.filter((one) => one.includes('$13.50'))).toEqual([]);
});

test('the title and the steps of founding a bank in both themes, by eye and by keyboard', async ({ page }) => {
  test.setTimeout(180_000);
  await prepare(page, { markets: true });
  for (const [i, way] of WAYS.entries()) {
    const [theme, density] = way, see = async (name: string) => {
      await looked(page, name, way);
      if (i === 0) await worked(page, name);
    };
    await page.goto('');
    await page.evaluate((display) => { localStorage.setItem('de-novo.display', JSON.stringify(display)); }, { theme, density });
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expect(page.locator('html')).toHaveAttribute('data-density', density);
    await expect(page.getByRole('button', { name: 'Found a new bank' })).toBeVisible();
    await see('title');
    await page.goto('#/new');
    await page.getByLabel('Seed').fill('E2E-1');
    await see('When and how you will run it');
    await next(page);
    await expect(page.getByRole('grid', { name: 'Counties' })).toBeVisible();
    await see('Where the bank opens');
    await next(page);
    await page.getByLabel('Bank name').fill('Quarry Lane Bank');
    for (const step of ['Name and charter', 'What kind of bank it is', 'How it opens', 'Capital raised from investors', 'The business plan', 'Charter']) {
      await expect(page.getByRole('heading', { level: 2, name: step, exact: true })).toBeAttached();
      if (step === 'The business plan') await expect(page.getByRole('columnheader', { name: /Year 3/ })).toBeVisible();
      if (step === 'Capital raised from investors') await expect(page.getByText(/required of a new bank/)).toBeVisible();
      if (step === 'How it opens') await expect(page.getByRole('columnheader', { name: 'Paid a year' })).toBeVisible();
      await see(step);
      if (step !== 'Charter') await next(page);
    }
  }
});
