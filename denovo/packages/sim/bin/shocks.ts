/**
 * Storms on invented counties (04 §5; Phase 9, Stage 33): one by hand beside the same game without it, and the
 * nation's drawn from the seed. Three counties, four banks, no shipped data.
 */
import { bankConfig, type BankConfig } from '@denovo/config';
import { createEngine, type EngineAssets, type GameState, type Struck } from '../src/index';
import { GROWTH_AT } from '../src/regional/state';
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
    s.shocks = { ...s.shocks, struck: [...(s.shocks?.struck ?? []), ...struck] };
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
  return { basis: 'Invented counties. Dollars in millions, the struck game less the same without the storm.', oneStorm: months, view: b.engine.shocks(struck), drawn: { struck: drawn.shocks?.struck, own: c.engine.shocks(drawn).own.length } };
}
