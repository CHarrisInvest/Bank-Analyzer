import type { Engine, GameState, MonthRef } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { BUSINESS_GAMES, marketAssets, WITH_CLIENTS, type BusinessGame, type Played } from './business-games';

/** What a screen shows, read as a player reads it: the rows of its tables and the figures of its panels, for the tests that set each beside the books. */
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replaceAll('&amp;', '&').replace(/\s+/g, ' ').trim();
export const words = (node: React.ReactNode): string => text(renderToStaticMarkup(node));
/** The rows of the table of that label, cell by cell; its heading left out. */
export function rowsOf(node: React.ReactNode, label: string): string[][] {
  const html = renderToStaticMarkup(node).replaceAll('&#x27;', '’'), at = html.indexOf(`<table`, Math.max(0, html.search(new RegExp(`<table[^>]*aria-label="${label}"`))));
  if (!new RegExp(`<table[^>]*aria-label="${label}"`).test(html)) return [];
  const body = html.slice(at, html.indexOf('</table>', at)).replace(/<thead.*?<\/thead>/s, '');
  return [...body.matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)].map((row) => [...(row[1] ?? '').matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/gs)].map((cell) => text(cell[1] ?? '')));
}
/** The month a game stands in. */
export const nowOf = (s: GameState): MonthRef => ({ period: s.meta.monthIndex, year: 2026 + Math.floor((6 + s.meta.monthIndex) / 12), monthOfYear: ((6 + s.meta.monthIndex) % 12) + 1 });
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** A month of the game by its name, reckoned here from July 2026. */
export const monthText = (month: number): string => `${MONTHS[(month + 6) % 12] ?? ''} ${String(2026 + Math.floor((month + 6) / 12))}`;
export const copyOf = (engine: Engine, s: GameState): GameState => engine.load(engine.save(s));
export const go = (engine: Engine, s: GameState, months = 1): GameState => { engine.advance(s, { target: { months }, stopOn: [] }); return s; };
/**
 * A set of books read account by account, cents: every account whose code begins with one of `codes` (`accounting/coa.json`: 1 what is
 * owned, 2 what is owed, 3 equity, 4 and on what is earned and spent), each as the ledger holds it, debits above zero.
 */
export const booked = (engine: Engine, balances: ArrayLike<number>, ...codes: readonly string[]): number => engine.catalog.chart.leaves.reduce((sum, one) => sum + (codes.some((code) => one.code.startsWith(code)) ? Number(balances[one.leaf]) : 0), 0);
/** The rows of the first table of a node, whatever it is called. */
export function firstTable(node: React.ReactNode): string[][] {
  const html = renderToStaticMarkup(node).replaceAll('&#x27;', '’'), body = html.slice(html.indexOf('<table'), html.indexOf('</table>')).replace(/<thead.*?<\/thead>/s, '');
  return [...body.matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)].map((row) => [...(row[1] ?? '').matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/gs)].map((cell) => text(cell[1] ?? '')));
}

const played = new Map<BusinessGame, { readonly engine: Engine; readonly save: Uint8Array }>();
/** Each of the games once a file, and a fresh copy of it whenever it is asked for. */
export async function gamesOf(): Promise<(name: BusinessGame) => Played> {
  const [plain, clients] = await Promise.all([marketAssets(), marketAssets(true)]);
  return (name) => {
    let one = played.get(name);
    if (!one) { const { engine, game } = BUSINESS_GAMES[name](WITH_CLIENTS.has(name) ? clients : plain); one = { engine, save: engine.save(game) }; played.set(name, one); }
    return { engine: one.engine, game: one.engine.load(one.save) };
  };
}
