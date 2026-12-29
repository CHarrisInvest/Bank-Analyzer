import { expect, type Page } from '@playwright/test';

/**
 * What can be measured of how a screen looks (19_ui_ux_spec.md §§8, 10, 11), told as a list of faults: text that is cut or broken in two, runs out
 * of its panel or lies over other text, a page wider than its window, a table that scrolls sideways out of reach of the keyboard,
 * a figure parted from its sign, "1 months", the marks the copy rules ban, ink too faint for its ground, and things that move for
 * a reader who asked for stillness. It does not replace looking.
 */
export async function faults(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found = new Set<string>(), root = document.querySelector<HTMLElement>('[role="dialog"]') ?? document.body;
    const say = (el: Element) => `"${(el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 70)}"`;
    const above = function* (el: Element) { for (let at: Element | null = el; at; at = at.parentElement) yield at; };
    const rgba = (color: string): [number, number, number, number] => { const [r = 0, g = 0, b = 0, a = 1] = (color.match(/[\d.]+/g) ?? []).map(Number); return [r, g, b, a]; };
    const over = (top: readonly number[], under: readonly number[]) => [0, 1, 2].map((i) => (top[i] ?? 0) * (top[3] ?? 1) + (under[i] ?? 0) * (1 - (top[3] ?? 1)));
    const light = (color: readonly number[]) => color.slice(0, 3).map((value) => value / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((sum, x, i) => sum + x * ([0.2126, 0.7152, 0.0722][i] ?? 0), 0);
    const contrast = (a: readonly number[], b: readonly number[]) => { const [high = 0, low = 0] = [light(a), light(b)].sort((x, y) => y - x); return (high + 0.05) / (low + 0.05); };

    const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    if (wide > 1) found.add(`the page runs over its window by ${wide}`);
    const long = document.documentElement.scrollHeight - document.documentElement.clientHeight;
    if (long > 1) found.add(`the window itself can be scrolled by ${long}, and the bar with it`);
    const boxes: { readonly el: Element; readonly text: Text; readonly left: number; readonly right: number; readonly top: number; readonly bottom: number }[] = [];
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      const text = node as Text, el = text.parentElement;
      // Charts keep their figures in a table beside them.
      if (!el?.checkVisibility() || !text.data.trim() || el.closest('svg, .uplot, script, style')) continue;
      const line = [...above(el)], styles = line.map((at) => getComputedStyle(at));
      if (styles.some((style) => style.clipPath !== 'none' || style.clip !== 'auto' || style.visibility === 'hidden')) continue;
      const range = document.createRange();
      range.selectNodeContents(text);
      const rects = [...range.getClientRects()].filter((rect) => rect.width > 1 && rect.height > 1);
      if (rects.length === 0) continue;
      for (const amount of text.data.matchAll(/[−+-]\$?[\d.,]*\d[KMB%]?|\$[\d.,]*\d[KMB]?/g)) {
        range.setStart(text, amount.index);
        range.setEnd(text, amount.index + amount[0].length);
        if (new Set([...range.getClientRects()].filter((rect) => rect.width > 0).map((rect) => Math.round(rect.top))).size > 1) found.add(`${amount[0]} is parted in ${say(el)}`);
      }
      for (const word of text.data.matchAll(/[A-Za-z’]{4,}/g)) {
        range.setStart(text, word.index);
        range.setEnd(text, word.index + word[0].length);
        if (new Set([...range.getClientRects()].filter((rect) => rect.width > 0).map((rect) => Math.round(rect.top))).size > 1) found.add(`"${word[0]}" is broken in ${say(el)}`);
      }
      const figure = /^[−+-]?\$?[\d.,]+[KMBT%]?$/.test(text.data.trim());
      // Where the end gives way to dots the browser tells the place of what is left alone.
      if (styles[0]?.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth && (figure || !line.slice(0, 2).some((one) => one.getAttribute('title')))) found.add(`${say(el)} is cut`);
      for (const rect of rects) {
        for (const [i, at] of line.entries()) {
          const style = styles[i], box = at.getBoundingClientRect();
          if (!style || /auto|scroll/.test(style.overflowX)) break;
          // A name too long for its column ends in dots and has the whole of it as its title; a figure never does.
          if (/hidden|clip/.test(style.overflowX) && rect.right > box.right + (figure ? 0.3 : 1.5) && (figure || !line.slice(0, i + 2).some((one) => one.getAttribute('title')))) found.add(`${say(el)} is cut`);
          if (/^(TD|TH|SECTION|BUTTON|LI)$/.test(at.tagName) && (rect.right > box.right + 1.5 || rect.left < box.left - 1.5)) found.add(`${say(el)} runs out of its ${at.tagName.toLowerCase()}`);
        }
        let { left, right, top, bottom } = rect;
        for (const [i, at] of line.entries()) if (styles[i]?.overflowX !== 'visible') { const box = at.getBoundingClientRect(); left = Math.max(left, box.left); right = Math.min(right, box.right); top = Math.max(top, box.top); bottom = Math.min(bottom, box.bottom); }
        if (right - left > 1 && bottom - top > 1 && !styles.some((style) => style.position === 'sticky' || style.position === 'fixed')) boxes.push({ el, text, left, right, top, bottom });
      }
      // What cannot be used now may be faint; so may what fades with it.
      if (line.some((at) => at.matches(':disabled, [aria-disabled="true"], [data-disabled]'))) continue;
      const own = styles[0];
      if (!own) continue;
      const grounds: number[][] = [];
      let unknown = false;
      for (const style of styles) { if (style.backgroundImage !== 'none') unknown = true; const ground = rgba(style.backgroundColor); if (ground[3] > 0) grounds.push(ground); if (ground[3] >= 1 || unknown) break; }
      if (unknown) continue;
      const ground = grounds.reduceRight<readonly number[]>((under, top) => over(top, under), [255, 255, 255]), size = parseFloat(own.fontSize), large = size >= 24 || (size >= 18.66 && Number(own.fontWeight) >= 700);
      const ratio = contrast(over(rgba(own.color), ground), ground);
      if (ratio < (large ? 3 : 4.5) - 0.005) found.add(`${say(el)} has a contrast of ${ratio.toFixed(2)}`);
    }
    boxes.sort((a, b) => a.top - b.top);
    for (const [i, a] of boxes.entries())
      for (const b of boxes.slice(i + 1)) {
        if (b.top > a.bottom - 4) break;
        if (a.text !== b.text && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4) found.add(`${say(a.el)} lies over ${say(b.el)}`);
      }
    for (const el of root.querySelectorAll<HTMLElement>('*')) {
      const style = getComputedStyle(el);
      if (/auto|scroll/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0 && el.tabIndex < 0 && !el.querySelector('[tabindex="0"], a, button, input, select')) found.add(`${say(el)} scrolls sideways out of reach of the keyboard`);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches && (parseFloat(style.transitionDuration) > 0.01 || (style.animationName !== 'none' && parseFloat(style.animationDuration) > 0.01))) found.add(`${el.tagName.toLowerCase()} ${say(el)} moves`);
    }
    const read = (root.matches('[role="dialog"]') ? root : (document.querySelector('main') ?? root)).innerText;
    for (const mark of read.matchAll(/.{0,30}(?:[·→✨]|(?:^|[^\d.,$])\b1 (?:months|years|days)\b|undefined|\bNaN\b|\[object).{0,30}/g)) found.add(`reads "${mark[0]}"`);
    return [...found];
  });
}

/** Waits until a screen has all it asks the engine for: what it reads is the same twice over. */
export async function still(page: Page): Promise<void> {
  const main = page.getByRole('main');
  await expect(main).not.toContainText(/Calculating|Asking/);
  let last = '';
  await expect.poll(async () => { const now = await main.innerText(), same = now === last; last = now; return same; }, { intervals: [150] }).toBe(true);
}

/** One screen as it is drawn whole, in both themes and with text at double size: no fault in any. `known`: words of older screens that existing tests read. */
export async function looksRight(page: Page, name: string, known: RegExp | null = null): Promise<void> {
  const told: string[] = [];
  for (const [theme, size] of [['vault', ''], ['ledger', ''], ['ledger', '200%']] as const) {
    await page.evaluate(([to, text]) => { document.documentElement.dataset['theme'] = to; document.documentElement.style.fontSize = text; }, [theme, size] as const);
    // A table says that it goes on past its edge once it has been measured again.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await page.evaluate(() => Promise.allSettled(document.getAnimations().map((one) => one.finished)));
    // It has at most two seconds for it: one still out of reach then is told.
    const late = Date.now() + 2_000;
    let found = await faults(page);
    while (found.some((fault) => fault.endsWith(' out of reach of the keyboard')) && Date.now() < late) found = await faults(page);
    told.push(...found.filter((fault) => !known?.test(fault)).map((fault) => `${name}, ${theme}${size ? `, text at ${size}` : ''}: ${fault}`));
  }
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  expect.soft(told).toEqual([]);
}
