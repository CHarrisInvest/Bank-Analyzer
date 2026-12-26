/**
 * Storms on invented counties (04 §5; Phase 9, Stage 33): one by hand beside the same game without it, and the
 * nation's drawn from the seed. Three counties, four banks, no shipped data.
 */
import { bankConfig, type BankConfig } from '@denovo/config';
import { createEngine, type EngineAssets, type GameState, type Struck } from '../src/index';
import { GROWTH_AT } from '../src/regional/state';
import { derivedRng, parseSeed } from '../src/core/rng';
import { platformProvider, register } from '../src/shocks/companies';
import { shutFor } from '../src/shocks/offices';
import { supplierEntity } from '../src/shocks/suppliers';
import { need } from './capital-markets';
import { stormAssets } from './insurer-market';
import { setup } from './servicing';

/** A year's property and casualty premium of the three counties, dollars: buildings of about $5 billion, $2 billion and $6 billion. */
export const PREMIUM = [80e6, 30e6, 100e6];
/** Counties no storm ever strikes of itself: those of a test are placed by hand. */
export const calm = () => stormAssets(0, 0.01, PREMIUM);

export interface ShockBench {
  readonly config?: BankConfig;
  readonly assets?: EngineAssets;
}

export function shockBench({ config = bankConfig, assets = calm() }: ShockBench = {}) {
  const engine = createEngine(config, { checkInvariants: true, assets });
  const open = (seed?: string, homeCounty: number | undefined = 0): GameState => {
    const { seed: usual, bankName, homeState, countyDeposits, commonStock, surplus, preOpeningCosts } = setup;
    return engine.newGame({ seed: seed ?? usual, bankName, homeState, countyDeposits, commonStock, surplus, preOpeningCosts, ...(homeCounty === undefined ? {} : { homeCounty }) });
  };
  const play = (s: GameState, months = 1) => {
    for (let i = 0; i < months && s.status === 'active'; i++) engine.advanceMonth(s);
    return s;
  };
  /** Strikes counties in the month about to be played, as the draw would have. */
  const strike = (s: GameState, ...hits: readonly (readonly [county: number, damage: number])[]) => {
    const month = s.meta.monthIndex;
    const value = (county: number) => Math.round(need(PREMIUM[county]) * config.insurer.policies.mix.property * config.insurer.catastrophe.values);
    const struck: Struck[] = hits.map(([county, damage]) => ({ month, county, hazard: 'hurricane', damage, value: value(county) }));
    const main = s.premises.offices.find((office) => office.main)?.county;
    const shut = shutFor(config.shocks, Math.min(1, struck.reduce((sum, row) => sum + (row.county === main ? row.damage : 0), 0)));
    const headOffice = [...(s.shocks?.headOffice ?? []), ...(shut > 0 ? [{ month, until: month + 1 + shut }] : [])];
    s.shocks = { ...s.shocks, struck: [...(s.shocks?.struck ?? []), ...struck], ...(headOffice.length ? { headOffice } : {}) };
    return s;
  };
  const S = engine.markets?.segments.length ?? 0;
  const M = engine.markets?.loanMarkets.length ?? 0;
  const deposits = (s: GameState, county: number) => need(s.markets).segments.slice(county * S, (county + 1) * S).reduce((a, b) => a + b, 0);
  /** Everything lent in a county's market, by every lender, the bank among them. */
  const loans = (s: GameState, county: number, market: string) => {
    const model = need(engine.markets);
    const held = need(s.markets);
    const m = model.loanMarkets.findIndex((entry) => entry.id === market);
    let sum = need(held.loanRemote[county * M + m]) + need(held.loanCreditUnions[county * M + m]) + need(held.loanOther[county * M + m]);
    for (let h = need(model.countyStart[county]); h < need(model.countyStart[county + 1]); h++) {
      const pair = need(model.holderPair[h]);
      if (pair >= 0) sum += need(held.loanLocal[pair * M + m]);
    }
    const k = s.franchise?.counties.indexOf(county) ?? -1;
    return sum + (k >= 0 ? need(s.franchise?.loans[k * M + m]) : 0);
  };
  const growth = (s: GameState, county: number, of: keyof typeof GROWTH_AT) => need(need(s.regional).growth[GROWTH_AT[of] * need(engine.regional).count + county]);
  const late = (s: GameState, bank: number) => {
    const { count, books } = need(engine.industry);
    const width = need(s.industry).late.length / (count * books.length);
    return Array.from(need(s.industry).late.slice(bank * books.length * width, (bank + 1) * books.length * width)).reduce((a, b) => a + b, 0);
  };
  return { engine, config, open, play, strike, deposits, loans, growth, late, segments: S, loanMarkets: M };
}

const millions = (x: number) => Math.round(x / 1e4) / 100;

/** The storm of a twentieth of the home county and the failure of the core's provider in one month: each alone, both, and neither, for a year. Dollars beside the game with neither. */
export function together() {
  const { config, suppliers } = noneFailing();
  const b = shockBench({ config });
  const core = platformProvider('core');
  const played: Record<string, GameState> = {};
  let at = 0;
  failing(b.play(b.open(), 6), suppliers, core, (s) => {
    if (suppliers.annual === 0) return b.play(s);
    at = s.meta.monthIndex;
    const odds = suppliers.annual;
    for (const [name, storm, supplier] of [['neither', false, false], ['storm', true, false], ['supplier', false, true], ['both', true, true]] as const) {
      const game = structuredClone(s);
      if (storm) b.strike(game, [0, 0.05]);
      suppliers.annual = supplier ? odds : 0;
      played[name] = b.play(game);
    }
    suppliers.annual = 0;
    return s;
  });
  const cents = (s: GameState, source: string) => s.bank.ledger.journal.reduce((n, entry) => n + (entry.period === at && entry.source === source ? entry.lines.reduce((x, line) => x + Math.max(0, line.amount), 0) : 0), 0) / 100;
  const calmGame = need(played['neither']);
  const rows = (['storm', 'supplier', 'both'] as const).map((name) => {
    const s = need(played[name]);
    const month = { repairs: cents(s, 'operations.storms'), supplier: cents(s, 'operations.suppliers'), retailSatisfaction: need(s.satisfaction.score[0]) - need(calmGame.satisfaction.score[0]), marks: s.incidents.hits.reduce((n, x) => n + x, 0) - calmGame.incidents.hits.reduce((n, x) => n + x, 0) };
    const lines = Math.max(at + 1, ...(s.shocks?.suppliers ?? []).map((row) => row.until), ...(s.shocks?.headOffice ?? []).map((row) => row.until)) - at - 1;
    return { name, ...month, monthsLinesStop: lines };
  });
  for (const s of Object.values(played)) b.play(s, 11);
  const year = (s: GameState) => s.summaries.slice(-12).reduce((n, x) => n + x.netIncome, 0) / 100;
  return { month: at, rows: rows.map((row) => ({ ...row, yearsIncome: Math.round(year(need(played[row.name])) - year(calmGame)) })) };
}

/** One storm by hand, a tenth of the home county's buildings, beside the same game without it; then two years of a stormy coast as drawn. */
export function example() {
  const b = shockBench();
  const [struck, calmGame] = [b.play(b.open(), 6), b.play(b.open(), 6)];
  b.strike(struck, [0, 0.1]);
  const months = [];
  for (let k = 0; k <= 38; k++) {
    b.play(struck);
    b.play(calmGame);
    if (k > 3 && k % 3 !== 0 && k !== 10 && k < 36) continue;
    const beside = (f: (s: GameState) => number) => f(struck) - f(calmGame);
    months.push({
      after: k,
      unemployment: beside((s) => need(need(s.regional).unemployment[0])),
      incomeShare: need(need(struck.regional).personalIncome[0]) / need(need(calmGame.regional).personalIncome[0]) - 1,
      countyDeposits: millions(beside((s) => b.deposits(s, 0))),
      countyBusinessLoans: millions(beside((s) => b.loans(s, 0, 'ci'))),
      bankDeposits: millions(beside((s) => need(s.summaries.at(-1)).deposits / 100)),
      bankLoans: millions(beside((s) => need(s.summaries.at(-1)).loans / 100)),
      otherBanksLate: millions(beside((s) => [0, 1, 2, 3].reduce((n, bank) => n + b.late(s, bank), 0))),
      elsewhere: millions(beside((s) => b.deposits(s, 2))),
    });
  }
  const c = shockBench({ assets: stormAssets(1.2, 0.004, PREMIUM) });
  const drawn = c.play(c.open(), 24);
  return { basis: 'Invented counties. Dollars in millions, the struck game less the same without the storm.', oneStorm: months, together: together(), view: b.engine.shocks(struck), drawn: { struck: drawn.shocks?.struck, own: c.engine.shocks(drawn).own.length } };
}

/** Figures under which no outside company fails until `failing` has one do so. */
export function noneFailing(config: BankConfig = bankConfig) {
  const suppliers = { ...config.shocks.suppliers, annual: 0 };
  return { config: { ...config, shocks: { ...config.shocks, suppliers } }, suppliers };
}
/** Plays to the first month whose own draws let this company fail and no other, sets the odds between the two, and plays that month: the seed draws it as it would in any game. Odds of none are put back unless they are to stay, for a save. */
export function failing(s: GameState, suppliers: { annual: number }, name: string, play: (s: GameState) => unknown, stay = false): number {
  suppliers.annual = 0;
  for (let i = 0; i < 90; i++) {
    const month = s.meta.monthIndex;
    const drawn = (name: string, at: number) => derivedRng(parseSeed(s.meta.seed), 'events', supplierEntity(name), at).uniform();
    const names = register(s, month).map((relied) => relied.name);
    const odds = names.map((name) => ({ name, at: drawn(name, month) }));
    // Where the odds stay for a save, none of the months just played may have had a failure by them either.
    const lately = stay ? names.flatMap((name) => Array.from({ length: Math.min(8, month) }, (_, k) => drawn(name, month - 1 - k))) : [];
    const mine = need(odds.find((entry) => entry.name === name)).at;
    const next = Math.min(0.31, ...lately, ...odds.flatMap((entry) => (entry.name === name ? [] : [entry.at])));
    if (mine < next) {
      suppliers.annual = 1 - (1 - (mine + next) / 2) ** 12;
      play(s);
      if (!stay) suppliers.annual = 0;
      return month;
    }
    play(s);
  }
  throw new Error(`${name} never fails alone`);
}
