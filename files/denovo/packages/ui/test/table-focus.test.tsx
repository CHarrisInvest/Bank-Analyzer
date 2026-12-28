// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { startTransition, useLayoutEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataTable, DENSITY, type DataColumn } from '../src/index';

/**
 * A key asks for a cell, and the cell has the focus: whatever else of the table is drawn in between, and however long its row takes to be drawn.
 * The order in which React runs what follows a drawing is set by hand here: on a slow machine it comes about by chance.
 */
interface Row { readonly id: string; readonly name: string; readonly held: number }
const ROWS: readonly Row[] = Array.from({ length: 300 }, (_, i) => ({ id: `r${String(i)}`, name: `Investor ${String(i)}`, held: i }));
const COLUMNS: readonly DataColumn<Row>[] = [{ id: 'name', header: 'Holder', value: (r) => r.name }, { id: 'held', header: 'Held', kind: 'number', value: (r) => r.held }];
const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
let scale = 1, scrolls: (() => void)[] = [];

beforeEach(() => {
  scrolls = [];
  const size = (name: string, get: (this: HTMLElement) => number) => Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get });
  size('offsetHeight', () => 400); size('offsetWidth', () => 900); size('clientHeight', () => 400); size('scrollHeight', () => 100_000);
  // The table measures the size of its text by a span of its own.
  globalThis.ResizeObserver = class {
    constructor(private readonly told: ResizeObserverCallback) {}
    observe(of: Element) { if (of.tagName === 'SPAN') this.told([{ contentRect: { width: DENSITY.comfortable.basePx * scale } } as ResizeObserverEntry], this); }
    unobserve() {}
    disconnect() {}
  };
  // The page hears of a scroll when the test says so.
  Element.prototype.scrollTo = function (this: Element, to?: unknown) { const { top } = to as { top: number }; scrolls.push(() => { this.scrollTop = top; this.dispatchEvent(new Event('scroll')); }); } as typeof Element.prototype.scrollTo;
  Element.prototype.scrollIntoView = () => {};
});
afterEach(() => { cleanup(); environment.IS_REACT_ACT_ENVIRONMENT = true; });

const cell = (row: number, column = 0) => document.querySelector<HTMLElement>(`[data-row="${String(row)}"][data-column="${String(column)}"]`);
const ring = () => { const on = document.activeElement as HTMLElement; return on.dataset['row'] === undefined ? on.tagName : `${on.dataset['row']}, ${on.dataset['column'] ?? ''}`; };
const press = (key: string, more: { readonly ctrlKey?: boolean } = {}) => document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more }));
const frames = (count: number) => new Promise<void>((done) => { const next = (left: number) => { if (left === 0) done(); else requestAnimationFrame(() => next(left - 1)); }; next(count); });

let redraw: (after?: () => void) => void = () => {};
/** A page round the table that is drawn again when asked, and does `after` once it has been and before what follows the drawing has run. */
function Around({ onSelect, rows = ROWS }: { readonly onSelect?: (id: string) => void; readonly rows?: readonly Row[] }) {
  const [then, setThen] = useState<{ readonly after: (() => void) | undefined }>({ after: undefined });
  redraw = (after) => startTransition(() => setThen({ after }));
  useLayoutEffect(() => {
    if (!then.after) return;
    // A drawing that takes longer than the 5 ms React works on end: it lets the page go on, and a key comes before the effects of that drawing.
    for (const end = performance.now() + 10; performance.now() < end; );
    queueMicrotask(then.after);
  }, [then]);
  return (
    <>
      <DataTable label="Holders" rows={rows} columns={COLUMNS} rowId={(r) => r.id} height={400} {...(onSelect ? { onSelect } : {})} />
      <button type="button">Elsewhere</button>
    </>
  );
}
/** The page, with the focus on a cell, and React left to its own order from there on. */
async function open(row: number, props: Parameters<typeof Around>[0] = {}, column = 0, settle = 3) {
  const shown = render(<Around {...props} />);
  act(() => cell(row, column)?.focus());
  expect(ring()).toBe(`${String(row)}, ${String(column)}`);
  environment.IS_REACT_ACT_ENVIRONMENT = false;
  // The row in use is brought into view for two frames after the text has been measured.
  await frames(settle);
  return shown;
}

describe.each([['100%', 1], ['200%', 2]] as const)('a key in a table, with text at %s', (_, times) => {
  beforeEach(() => { scale = times; });

  it.each([['ArrowDown', 0, '6, 0'], ['ArrowUp', 0, '4, 0'], ['ArrowRight', 0, '5, 1'], ['ArrowLeft', 1, '5, 0']] as const)('%s moves the focus though another drawing is still being followed up', async (key, column, to) => {
    await open(5, {}, column);
    await new Promise<void>((done) => { redraw(() => { press(key); done(); }); });
    await frames(3);
    expect(ring()).toBe(to);
  });

  it('acts on the row that shows the focus, and the arrows go on from there, however often it is drawn in between', async () => {
    const chosen: string[] = [];
    await open(2, { onSelect: (id) => chosen.push(id) });
    for (let row = 3; row < 9; row++) {
      await new Promise<void>((done) => { redraw(() => { press('ArrowDown'); done(); }); });
      await frames(2);
      expect(ring()).toBe(`${String(row)}, 0`);
      press('Enter');
      expect(chosen.at(-1)).toBe(`r${String(row)}`);
    }
  });

  it('waits for a row that is drawn late, through other drawings', async () => {
    await open(5);
    press('End', { ctrlKey: true });
    expect(cell(299)).toBeNull();
    for (let k = 0; k < 4; k++) { redraw(); await frames(3); }
    expect(ring()).toBe('5, 0');
    // A key held down for the next one is no other wish.
    press('Control', { ctrlKey: true });
    for (const scroll of scrolls.splice(0)) scroll();
    await vi.waitFor(() => expect(ring()).toBe('299, 1'));
    // From where it arrived.
    press('ArrowUp');
    await vi.waitFor(() => expect(ring()).toBe('298, 1'));
  });

  it('comes before what brings the row in use back into view once the text has been measured', async () => {
    await open(5, {}, 0, 0);
    press('End', { ctrlKey: true });
    await frames(4);
    for (const scroll of scrolls.splice(0)) scroll();
    await vi.waitFor(() => expect(ring()).toBe('299, 1'));
  });

  it('is given up where the player goes to another cell or leaves the table before its row is drawn', async () => {
    await open(5);
    press('End', { ctrlKey: true });
    cell(7)?.focus();
    for (const scroll of scrolls.splice(0)) scroll();
    await vi.waitFor(() => expect(cell(299)).not.toBeNull());
    await frames(8);
    expect(ring()).not.toContain('299');
    cleanup();
    environment.IS_REACT_ACT_ENVIRONMENT = true;
    await open(5);
    press('End', { ctrlKey: true });
    screen.getByRole('button', { name: 'Elsewhere' }).focus();
    for (const scroll of scrolls.splice(0)) scroll();
    await vi.waitFor(() => expect(cell(299)).not.toBeNull());
    await frames(8);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Elsewhere' }));
  });

  it.each([['Enter', false], [' ', false], ['c', true], ['x', false]] as const)('is given up where the player presses "%s" before its row is drawn: that acts on the row with the focus, and the next arrow goes on from there', async (key, ctrlKey) => {
    const chosen: string[] = [], writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    await open(5, { onSelect: (id) => chosen.push(id) });
    press('End', { ctrlKey: true });
    await frames(2);
    press(key, { ctrlKey });
    expect([chosen, writeText.mock.calls]).toEqual([key === 'Enter' || key === ' ' ? ['r5'] : [], key === 'c' ? [['Investor 5']] : []]);
    await frames(8);
    // The list has gone back to the row.
    for (const scroll of scrolls.splice(0).slice(-1)) scroll();
    await frames(8);
    expect(ring()).toBe('5, 0');
    press('ArrowUp');
    await vi.waitFor(() => expect(ring()).toBe('4, 0'));
  });

  it('is given up at a press of the pointer, on the row with the focus or on nothing at all', async () => {
    await open(5);
    press('End', { ctrlKey: true });
    await frames(2);
    cell(5)?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    press('ArrowUp');
    await vi.waitFor(() => expect(ring()).toBe('4, 0'));
    press('End', { ctrlKey: true });
    await frames(2);
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    (document.activeElement as HTMLElement).blur();
    for (const scroll of scrolls.splice(0)) scroll();
    await vi.waitFor(() => expect(cell(299)).not.toBeNull());
    await frames(8);
    expect(ring()).toBe('BODY');
  });

  it('goes on from the cell asked for before it, where that is still to be drawn', async () => {
    await open(5);
    press('End', { ctrlKey: true });
    await frames(2);
    press('ArrowUp');
    press('ArrowUp');
    for (const scroll of scrolls.splice(0)) scroll();
    await vi.waitFor(() => expect(ring()).toBe('297, 1'));
  });

  it('goes on from the row with the focus where the rows over it are others than before', async () => {
    const { rerender } = await open(5);
    rerender(<Around rows={ROWS.slice(2)} />);
    await vi.waitFor(() => expect(ring()).toBe('3, 0'));
    press('ArrowDown');
    await frames(3);
    expect([ring(), document.activeElement?.textContent]).toEqual(['4, 0', 'Investor 6']);
  });

  it('goes to the last row where the list has grown shorter before the one it asked for was drawn', async () => {
    const { rerender } = await open(5);
    press('End', { ctrlKey: true });
    rerender(<Around rows={ROWS.slice(0, 9)} />);
    await vi.waitFor(() => expect(ring()).toBe('8, 1'));
  });
});
