import { expect, type Page } from '@playwright/test';
import { SECTIONS } from '../src/sections';

/** Every page of the rail, by the end of its address. */
export const PAGES: readonly string[] = SECTIONS.flatMap((section) => section.tabs.map((tab) => tab.to.replace('/play/', '')));

/** Goes to a page and waits until it has all it asks the engine for. */
export async function goTo(page: Page, path: string): Promise<void> {
  await page.evaluate((to) => { location.hash = to; }, `#/play/${path}`);
  await settled(page);
}
/** Waits until what the page reads is the same twice over: a page says "Calculating" while it waits for the engine. */
export async function settled(page: Page): Promise<void> {
  // The page itself, beside its heading and tabs, which stand before it does.
  const main = page.locator('main > div:last-child');
  let last = '';
  await expect.poll(async () => { const now = await main.innerText(), same = now === last && now !== '' && !/Calculating|Being worked out/.test(now); last = now; return same; }, { intervals: [120], timeout: 20_000 }).toBe(true);
}
/** Sets the size of the text while the page is open, as a reader does, and waits until the tables and charts have been measured again. */
export async function textAt(page: Page, size: '100%' | '125%' | '200%'): Promise<void> {
  await page.evaluate((to) => { document.documentElement.style.fontSize = to === '100%' ? '' : to; }, size);
  await page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done))); }));
}

/** The levels skipped by the headings read in turn, in the window open or on the page: each heading that stands more than one under the one before it. */
export async function skipped(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const root = document.querySelector('[role="dialog"]') ?? document, found = [...root.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6')].filter((one) => one.checkVisibility());
    // A window begins at the second level, under the name of the page it lies over.
    let last = root === document ? 0 : 1;
    return found.flatMap((one) => { const level = Number(one.tagName[1]), said = level > last + 1 ? [`"${one.textContent ?? ''}" is at level ${String(level)} after level ${String(last)}`] : []; last = level; return said; });
  });
}

export interface Seen { readonly label: string; /** Rows of the table, its totals among them. */ readonly rows: number; /** Rows that are seen before it scrolls. */ readonly seen: number; /** What is wrong with how its rows stand. */ readonly wrong: readonly string[] }
/** Every table of the page: how many of its rows are seen whole before it scrolls, and whether each stands right under the one before. */
export async function tablesOf(page: Page): Promise<Seen[]> {
  return page.getByRole('grid').evaluateAll((grids) => grids.map((grid) => {
    const label = grid.getAttribute('aria-label') ?? '', [head, ...rest] = [...grid.querySelectorAll<HTMLElement>('[role="row"]')].map((row) => ({ at: Number(row.getAttribute('aria-rowindex')), box: row.getBoundingClientRect(), text: row.querySelector<HTMLElement>('[role="rowheader"], [role="columnheader"]') }));
    const rows = Number(grid.getAttribute('aria-rowcount')) - 1, tall = rest[0]?.box.height ?? 1, wrong: string[] = [];
    const drawn = rest.filter((row) => row.at <= rows || !grid.querySelector('[role="rowgroup"]:nth-child(3)')).sort((a, b) => a.at - b.at);
    for (const [i, row] of drawn.entries()) {
      const before = drawn[i - 1];
      if (before && row.at === before.at + 1 && Math.abs(row.box.top - before.box.bottom) > 1) wrong.push(`row ${String(row.at)} stands ${String(Math.round(row.box.top - before.box.bottom))} px off the one before it`);
      const text = row.text?.firstElementChild;
      if (text && text.scrollHeight > row.box.height + 1) wrong.push(`the text of row ${String(row.at)} is taller than the row`);
    }
    // To the last pixel but one: heights of type are rounded.
    return { label, rows, seen: Math.min(rows, Math.floor((grid.clientHeight - (head?.box.height ?? 0) + 1) / tall)), wrong };
  }));
}

/** What runs over the window, or over the page beside the rail. */
export async function tooWide(page: Page): Promise<number> {
  return page.evaluate(() => { const own = document.querySelector('main > div:last-child'); return Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, own ? own.scrollWidth - own.clientWidth : 0); });
}

/** Names and figures of the page's drawn charts that lie over each other or run out of their chart. */
export async function chartFaults(page: Page): Promise<string[]> {
  return page.locator('figure svg').evaluateAll((all) => all.flatMap((svg) => {
    const frame = svg.closest('figure')?.getBoundingClientRect(), texts = [...svg.querySelectorAll('text')].filter((text) => text.textContent !== '').map((text) => ({ says: text.textContent ?? '', box: text.getBoundingClientRect() }));
    return texts.flatMap(({ says, box }, i) => [
      ...texts.slice(i + 1).filter((other) => Math.min(box.right, other.box.right) - Math.max(box.left, other.box.left) > 1 && Math.min(box.bottom, other.box.bottom) - Math.max(box.top, other.box.top) > 3).map((other) => `"${says}" lies over "${other.says}"`),
      ...(frame && (box.left < frame.left - 1 || box.right > frame.right + 1) ? [`"${says}" runs out of its chart`] : []),
    ]);
  }));
}

/** The headings of the page's tables that are cut, with the arrow of a sort beside those that have one: a space of 4 px and an arrow of 12. */
export async function cutHeadings(page: Page): Promise<string[]> {
  return page.getByRole('columnheader').evaluateAll((all) => all.flatMap((one) => {
    const text = one.firstElementChild;
    if (!(text instanceof HTMLElement) || !one.closest('[role="grid"]')) return [];
    // What the heading needs is measured by its words, which a cell with room to spare does not say.
    const range = document.createRange(), style = getComputedStyle(one);
    range.selectNodeContents(text);
    const needs = range.getBoundingClientRect().width + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + (/ending$/.test(one.getAttribute('aria-sort') ?? '') ? 16 : 0), has = one.getBoundingClientRect().width;
    return needs > has + 0.5 ? [`${one.closest('[role="grid"]')?.getAttribute('aria-label') ?? ''}: "${one.textContent ?? ''}" needs ${String(Math.ceil(needs))} and has ${String(Math.round(has))}`] : [];
  }));
}
