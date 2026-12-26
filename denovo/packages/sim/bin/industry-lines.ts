/**
 * `pnpm sim:run --industry-lines-example`: where the other banks' fee income comes from (Phase 9
 * Stage 34, `industry/businesses.ts`), on invented banks: every filed line in its place, a year by
 * business beside the same game with the switch off, a boom, a bust, a start and a wind-down, an insurance desk of the player's taking from
 * the same clients, and a bank closed with its lines gone to its buyer. Nothing here is shipped data.
 */
import { bankConfig, servicePools, serviceConfig, INDUSTRY_FAMILIES, type BankConfig } from '@denovo/config';
import { createEngine, createIndustryBusinesses, FAMILIES, type EngineOptions, type GameState } from '../src/index';
import type { Rng } from '../src/core/rng';
import type { IndustryAccrual } from '../src/industry/month';
import { FIXTURE_BANKS, industryFixture, type FixtureBank } from '../test/industry-fixture';
import { fixtureAssets } from '../test/macro-fixture';
import { marketsFixture, OFFICES } from '../test/markets-fixture';
import { regionalFixture } from '../test/regional-fixture';
import { openAgency } from './agency';
import { setup } from './treasury';

const M = 1e6;
/** The three invented counties and the nation. */
const PLACES = 4;
const [ALDER, BIRCH] = FIXTURE_BANKS as [FixtureBank, FixtureBank];
/** Client assets by bank, dollars: Alder files trust income and no balance. */
export const CLIENTS = [0, 8000 * M, 0, 0, 0];
/** Alder with a line of every kind the filings can leave in doubt, Birch with all five businesses, and Elm: one office, and a living from home loans made everywhere, whose costs could not hold a usual desk's. */
export const BANKS: readonly FixtureBank[] = [
  { ...ALDER, values: { ...ALDER.values, incFiduciary: 0.9 * M, incBrokerageInsurance: 0.4 * M, incMortgageBanking: 1.2 * M, incTrading: -0.1 * M, incOtherNoninterest: 0.5 * M } },
  { ...BIRCH, values: { ...BIRCH.values, incFiduciary: 40 * M, incBrokerageInsurance: 12 * M, incMortgageBanking: 20 * M, incTrading: 6 * M, incOtherNoninterest: 15 * M } },
  ...FIXTURE_BANKS.slice(2),
  { name: 'Elm Home Bank', values: { filed: 1, incQuarters: 4, peerGroup: 0, standardsLevel: 3, depositCost: 0.02, loanGrowth: 0.04, depositGrowth: 0.04, payoutRatio: 0,
    cash: 60 * M, secTreasuryAgency: 100 * M, loanMortgageWarehouse: 240 * M, otherAssets: 10 * M, depMoneyMarket: 200 * M, depTimeLarge: 100 * M, commonStock: 60 * M,
    yieldResidential: 0.06, yieldCi: 0.075, yieldConsumer: 0.08, yieldCommercialRealEstate: 0.065, yieldCard: 0.13, yieldOtherLoans: 0.066,
    incLoans: 15 * M, incSecurities: 4 * M, incBalances: 2 * M, expSavings: 4 * M, expTime: 2 * M, incMortgageBanking: 60 * M, incOtherNoninterest: 2 * M, expSalaries: 14 * M, expOtherNoninterest: 6 * M, expTaxes: 13 * M, incNetIncome: 42 * M, incAverageAssets: 400 * M, employees: 90, secRepriceYears3: 1 } },
];

/** With `regional`, the three counties live: incomes, homes and people move, each at its own pace. */
export function assets(regional = false, banks: readonly FixtureBank[] = BANKS, clients: readonly number[] = CLIENTS) {
  const markets = marketsFixture({ offices: [...OFFICES, [4, 1, 11, 300 * M]] });
  const industry = industryFixture({ banks });
  Object.assign(industry.seeds.table.columns, { fiduciaryAssets: Float64Array.from(clients) });
  markets.loanTam.meta.fees = servicePools.map((id) => ({ id, label: id, unit: id === 'treasury' ? 'count' : 'dollars', poolColumn: id, national: 30000 * serviceConfig.pools[id].unit, nationalBanks: id === 'wealth' ? 3000 * 250000 : null, switchRate: 0.12 }));
  for (const id of servicePools) Object.assign(markets.loanTam.table.columns, { [id]: new Float64Array(3).fill(10000 * serviceConfig.pools[id].unit) });
  return { ...fixtureAssets(), industry, markets, ...(regional && { regional: regionalFixture({ counties: 3 }) }) };
}
/** The same game with the banks' businesses on or off. */
export const switched = (on: boolean): BankConfig => ({ ...bankConfig, industryBusinesses: { ...bankConfig.industryBusinesses, on } });
export const bench = (config: BankConfig = bankConfig, options: Pick<EngineOptions, 'observeIndustry'> = {}, regional = false) => createEngine(config, { ...options, checkInvariants: true, assets: assets(regional) });

type Businesses = ReturnType<typeof createIndustryBusinesses>;
/** Elm's home lending through a year at half as much again and a year at half its usual pace, then an agency it starts, and Birch's trust business wound down. */
function life(engine: ReturnType<typeof bench>, businesses: Businesses) {
  const run = (name: string, bank: number, family: number, months: number, pace: (month: number) => number, prepare: (s: GameState) => void) => {
    const s = engine.newGame(setup);
    engine.advanceMonth(s);
    prepare(s);
    const state = s.industry, book = state?.businesses;
    if (!state || !book) throw Error('Missing businesses');
    const at = bank * FAMILIES + family, rows = [];
    for (let month = 0; month < months; month++) {
      const fees = new Float64Array(FAMILIES);
      businesses.compete(state, { owner: s.markets?.owner ?? [], incomes: null, homes: null, lending: (book.opened[0] as number) * pace(month), bankPart: book.opened[1] as number, clients: 0, commissions: new Map(), homeShare: new Map(), homeShareNation: 0 });
      businesses.earn(state, bank, fees);
      const usual = (book.income[at] as number) / 12, team = book.team[at] as number;
      // Its other businesses cost nothing here, so that what is shown is this one's.
      for (let k = 0; k < FAMILIES; k++) if (k !== family) { fees[k] = 0; book.team[bank * FAMILIES + k] = 0; }
      const { paid, people } = businesses.spend(state, bank, fees, month % 3 === 2);
      rows.push({ month, asked: usual * (family === 3 ? pace(month) : 1), earned: fees[family], paidAway: paid, people, ofThemSeverance: people - (team * (state.costIndex[0] as number)) / 12, clients: book.stock[at], teamAfter: book.team[at] });
    }
    return { name, bank: BANKS[bank]?.name, rows };
  };
  const chance = (yes: boolean) => ({ chance: () => yes }) as unknown as Rng;
  return [
    run('home lending: a year at half as much again, then a year at half', 4, 3, 24, (month) => (month < 12 ? 1.5 : 0.5), () => undefined),
    run('brokerage and insurance started: two years to its size', 4, 2, 24, () => 1, (s) => s.industry && businesses.review(s.industry, { draw: (bank) => chance(bank === 4) })),
    run('trust wound down over a year', 1, 1, 12, () => 1, (s) => { if (s.industry?.businesses) s.industry.businesses.closing[FAMILIES + 1] = bankConfig.industryBusinesses.exit.months; }),
  ];
}

export function example() {
  const rows: IndustryAccrual[] = [];
  const engine = bench(bankConfig, { observeIndustry: (line) => { rows[line.bank] = line; } });
  const model = engine.industry;
  if (!model) throw Error('Missing banks');
  const businesses = createIndustryBusinesses(model, { config: bankConfig.industryBusinesses, service: bankConfig.service, markets: engine.markets, severanceMonths: bankConfig.staffing.hiring.severanceMonths });
  const filed = BANKS.map((bank, b) => ({ bank: bank.name, lines: businesses.placed(b), total: businesses.placed(b).reduce((sum, line) => sum + line.filed, 0) }));

  const flat: IndustryAccrual[] = [];
  const off = bench(switched(false), { observeIndustry: (line) => { flat[line.bank] = line; } });
  const s = engine.newGame(setup);
  const t = off.newGame(setup);
  const months = [];
  for (let month = 0; month < 24; month++) {
    engine.advanceMonth(s);
    off.advanceMonth(t);
    if (month > 1 && month % 6 !== 5) continue;
    months.push({ month, banks: rows.map((row, b) => ({ bank: BANKS[b]?.name, fees: row.fees, ...(row.business && { byBusiness: Object.fromEntries(INDUSTRY_FAMILIES.map((id, k) => [id, row.business?.fees[k]])), rest: row.fees - row.business.fees.reduce((sum, value) => sum + value, 0), paidAway: row.business.paid, people: row.business.people }), costs: row.expense, switchedOff: { fees: flat[b]?.fees, costs: flat[b]?.expense } })) });
  }

  // A boom, a bust, a start and a wind-down of one bank's business each, month by month, with nothing else moving.
  const lives = life(engine, businesses);

  // An insurance agency of the player's, beside the same game in which it stops at the door: what it wins comes off the others once.
  const desk = openAgency(undefined, undefined, undefined, engine);
  const commissions = (g: GameState) => BANKS.reduce((sum, _, b) => sum + (g.industry?.businesses?.income[b * FAMILIES + 2] ?? 0), 0);
  const outside = (g: GameState) => g.industry?.businesses?.outside.subarray(PLACES, 2 * PLACES).reduce((sum, value) => sum + value, 0) ?? 0;
  const held = (g: GameState) => g.entityBooks?.services?.markets.filter((p) => p.pool === 'insurance').reduce((sum, p) => sum + p.awards.reduce((n, w) => n + w.stock, 0), 0) ?? 0;
  const contest = [];
  for (let month = 0; month < 6; month++) {
    const before = { banks: commissions(desk), outside: outside(desk), player: held(desk) };
    engine.advanceMonth(desk);
    contest.push({ month: desk.meta.monthIndex - 1, player: { from: before.player, to: held(desk) }, banks: { from: before.banks, to: commissions(desk) }, outside: { from: before.outside, to: outside(desk) } });
  }
  return { units: 'dollars; fees and costs a month, filed lines a year; `now` and `asked` give home lending at its ordinary pace; the player’s clients in units of $2,000 of premium', filed, months, lives, contest, now: engine.industryBusinesses(s) };
}
