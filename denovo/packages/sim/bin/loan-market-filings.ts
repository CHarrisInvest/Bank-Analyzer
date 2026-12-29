/**
 * The loan market beside the filings (Stage 34, B10; STATUS item 27): `pnpm exec tsx bin/loan-market-filings.ts [--years 10] [--seed FAILURES-1]`
 * from `packages/sim`, on the data as shipped, with the county markets. The banks play the game's own economy beside a bank that lends
 * nothing, and what they sell one another is added up by kind of loan and by year: the principal, the price over face, and what the sellers
 * gained. Beside it stands what the same banks filed as mortgage banking income. It reads the game and changes nothing in it; the rule of
 * the price is not its business.
 */
import { bankConfig } from '@denovo/config';
import { bankSeedsMetaSchema, banksFileSchema, creditUnionsFileSchema, currentDataSchema, decodeColumns, depositModelsFileSchema, depositTamMetaSchema, geoIndexSchema, geoStatesSchema, loanFeeTamMetaSchema, loanFootprintMetaSchema, macroInitialStateSchema, regionalMetaSchema } from '@denovo/data-schema';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { incomeAssets } from './income-assets';
import type { PublishLoans } from '../src/game/month/loans';
import { marketBook } from '../src/industry/loan-market';
import { createEngine, money, type EngineAssets, type GameState, type IndustryModel } from '../src/index';

/** What one buyer took of a slice a bank sold in a month, and what it paid. Cents. */
export interface Sale { readonly month: number; readonly slice: string; readonly seller: number; readonly book: number; readonly coupon: number; readonly face: number; readonly paid: number; readonly outside: number }
type Sold = Parameters<PublishLoans>[1];

/** What the other banks sold, one row a buyer, from the sales as they settled: a bank buys and holds a title, an investor outside takes its piece whole and leaves none. Nothing the player sold is in it. */
export function salesOf(sold: Sold, bookOf: (product: number) => number): Sale[] {
  return sold.flatMap(({ listing: { month, lot }, fills }) => {
    const seller = lot.owner;
    return seller === 'player' ? [] : fills.map((f) => ({ month, slice: [month, seller, lot.cell, lot.tier].join(':'), seller, book: bookOf(lot.product), coupon: lot.coupon, face: f.principal, paid: f.consideration, outside: f.buyer === 'outside' ? f.principal : 0 }));
  });
}
/** The kind of loan on the banks' books that a product of the market stands for. */
export const booksOf = (engine: ReturnType<typeof createEngine>) => (product: number) => {
  const id = marketBook(engine.catalog, product), at = engine.industry?.books.findIndex((b) => b.id === id) ?? -1;
  if (at < 0) throw new Error('A loan sold of no kind the banks hold');
  return at;
};
/** Coupons under 4%, to 6% and over, where low-rate home loans show. */
export const COUPONS = [[0, 0.04], [0.04, 0.06], [0.06, Infinity]] as const;
export function tally(sales: readonly Sale[]) {
  const sum = (f: (s: Sale) => number) => sales.reduce((n, s) => n + f(s), 0), face = sum((s) => s.face), prices = sales.map((s) => s.paid / s.face);
  return {
    slices: new Set(sales.map((s) => s.slice)).size, sellers: new Set(sales.map((s) => s.seller)).size, face: face / 100, toOutside: sum((s) => s.outside) / 100,
    /** The price over face, as a share of it: all together, and the dearest and the cheapest slice. */
    overFace: face ? sum((s) => s.paid) / face - 1 : null, least: prices.length ? Math.min(...prices) - 1 : null, most: prices.length ? Math.max(...prices) - 1 : null,
    /** Over face and under it apart: a gain and a loss do not hide each other. Before the allowance the seller lets go. */
    gain: sum((s) => s.paid - s.face) / 100, gained: sum((s) => Math.max(0, s.paid - s.face)) / 100, lost: sum((s) => Math.min(0, s.paid - s.face)) / 100,
  };
}
/** The table: by kind of loan, and its low, middle and high coupons; then what each year came to by kind. */
export function table(model: Pick<IndustryModel, 'books'>, sales: readonly Sale[], years: number) {
  return model.books.map((kind, book) => {
    const own = sales.filter((s) => s.book === book);
    return { id: kind.id, label: kind.label, ...tally(own), byCoupon: COUPONS.map(([low, high]) => ({ from: low, ...tally(own.filter((s) => s.coupon >= low && s.coupon < high)) })),
      byYear: Array.from({ length: years }, (_, y) => { const { face, overFace, gain } = tally(own.filter((s) => Math.floor(s.month / 12) === y)); return { face, overFace, gain }; }) };
  });
}
/** What the banks filed as mortgage banking income over their latest four quarters, dollars: all of them, and those who sold in the game. */
export function filed(model: Pick<IndustryModel, 'count' | 'column'>, sales: readonly Sale[]) {
  const column = model.column('incMortgageBanking'), sold = new Set(sales.map((s) => s.seller));
  let all = 0, filers = 0, sellers = 0;
  for (let b = 0; b < model.count; b++) {
    const v = Number(column[b]);
    all += v;
    if (v) filers++;
    if (sold.has(b)) sellers += v;
  }
  return { all, filers, sellers };
}
/** An engine that hands over what is sold, and the months it is played for. */
export function watched(options: { readonly assets: EngineAssets; readonly checkInvariants: boolean }) {
  const sold: Sold[number][] = [], engine = createEngine(bankConfig, { ...options, observeLoanJournal: (_, now) => { sold.push(...now); } });
  return { engine, play(game: GameState, years: number) {
    for (let k = 0; k < years * 12; k++) {
      engine.advanceMonth(game);
      if (game.status !== 'active') throw new Error('The bank that lends nothing was closed');
    }
    return salesOf(sold, booksOf(engine));
  } };
}

/** The data as shipped, as the game loads it. */
export function shipped(): EngineAssets {
  const root = fileURLToPath(new URL('../../../apps/web/public/data/', import.meta.url)), read = (file: string): unknown => JSON.parse(readFileSync(resolve(root, file), 'utf8')), bytes = (file: string) => readFileSync(resolve(root, file));
  const { dataVersion } = currentDataSchema.parse(read('current.json')), json = (file: string) => read(`${dataVersion}/${file}`), columns = (file: string) => decodeColumns(bytes(`${dataVersion}/${file}`));
  const seeds = bankSeedsMetaSchema.parse(json('institutions/seeds.json')), regional = regionalMetaSchema.parse(json('markets/regional.json'));
  const depositTam = depositTamMetaSchema.parse(json('markets/deposit-tam.json')), loanTam = loanFeeTamMetaSchema.parse(json('markets/loan-fee-tam.json')), footprint = loanFootprintMetaSchema.parse(json('institutions/loan-footprint.json'));
  return {
    macro: macroInitialStateSchema.parse(json('macro/initial-state.json')),
    regional: { meta: regional, table: columns('markets/' + regional.file) },
    industry: { banks: banksFileSchema.parse(json('institutions/banks.json')), seeds: { meta: seeds, table: columns('institutions/' + seeds.file) } },
    markets: {
      geo: geoIndexSchema.parse(json('geo/geo-index.json')), states: geoStatesSchema.parse(json('geo/states.json')), branches: columns('institutions/branches.bin'),
      depositModels: depositModelsFileSchema.parse(json('institutions/deposit-models.json')), creditUnions: creditUnionsFileSchema.parse(json('institutions/credit-unions.json')),
      depositTam: { meta: depositTam, table: columns('markets/' + depositTam.file) }, loanTam: { meta: loanTam, table: columns('markets/' + loanTam.file) },
      loanFootprint: { meta: footprint, table: columns('institutions/' + footprint.file) }, ...incomeAssets(read, bytes, dataVersion),
    },
  };
}
export function report(years: number, seed: string) {
  const { engine, play } = watched({ checkInvariants: false, assets: shipped() });
  const game = engine.newGame({ seed, bankName: 'Failure Check Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: money.fromDollars(3_000_000), surplus: money.fromDollars(27_000_000), preOpeningCosts: money.fromDollars(1_500_000), style: 'chair' });
  const idle = engine.submitDecisions(game, { loanOffered: Object.fromEntries(engine.catalog.loans.map((p) => [p.id, false])) }), { industry } = engine;
  if (!idle.ok || !industry) throw new Error('The bank could not be set to lend nothing, or there are no other banks');
  const sales = play(game, years);
  return { years, seed, hash: engine.hash(game), filedMortgageBanking: filed(industry, sales), all: tally(sales), kinds: table(industry, sales, years) };
}
const big = (v: number) => `$${(v / 1e6).toFixed(1)}M`, part = (v: number | null) => (v === null ? '-' : `${(100 * v).toFixed(2)}%`);
/** The report in lines, dollars a year. */
export function print({ years, seed, hash, filedMortgageBanking: f, all, kinds }: ReturnType<typeof report>) {
  const line = (name: string, t: ReturnType<typeof tally>) => name.padEnd(34) + [t.slices, t.sellers, big(t.face / years), big(t.toOutside / years), part(t.overFace), part(t.least), part(t.most), big(t.gained / years), big(t.lost / years)].map((v) => String(v).padStart(12)).join('');
  const out = [`The loan market beside the filings: ${years} years of ${seed}, what the other banks sold, dollars a year (game ${hash})`,
    'Kind of loan'.padEnd(34) + ['Slices', 'Sellers', 'Sold', 'To others', 'Over face', 'Cheapest', 'Dearest', 'Gained', 'Lost'].map((h) => h.padStart(12)).join('')];
  for (const k of kinds) {
    if (!k.slices) continue;
    out.push(line(k.label, k));
    for (const c of k.byCoupon) if (c.slices) out.push(line(`  ${c.from === 0 ? 'under 4%' : c.from === 0.04 ? '4% to 6%' : '6% and over'}`, c));
  }
  out.push(line('All', all), `Filed as mortgage banking income over the latest year: ${big(f.all)} by ${f.filers} banks, ${big(f.sellers)} of it by those that sold loans here. The filing is their whole business of loans made, sold to investors and serviced; the market is what they sold one another.`);
  for (const k of kinds) if (k.slices) out.push(`${k.label} by year, sold and over face: ${k.byYear.map((y) => `${big(y.face)} ${part(y.overFace)}`).join('; ')}`);
  return out.join('\n');
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { years: { type: 'string', default: '10' }, seed: { type: 'string', default: 'FAILURES-1' }, json: { type: 'boolean', default: false } } }), years = Number(values.years);
  if (!Number.isInteger(years) || years < 1 || years > 30) throw new Error('--years takes a whole number from 1 to 30');
  const x = report(years, values.seed);
  console.log(values.json ? JSON.stringify(x, null, 1) : print(x));
  process.exit(0);
}
