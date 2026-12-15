/** Paired H2 experiments using invented banks only. Run with tsx, see README. */
import { bankConfig } from '@denovo/config';
import { countyBranchHeld, DEPOSIT_MARKET, DM, guestDepositGain, guestDepositPull, createEngine, money, type GameState, type DecisionPatch } from '../src/index';
import { financialPeriod, reportingMonth } from '../src/game/reporting';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { marketsFixture, OFFICES } from './markets-fixture';

// Split the same incumbents' branch balances across more offices in the denser markets.
// The three counties differ in stocks, loan demand, CU, digital and corporate exposure too.
export const counties = [
  { name: 'rural', home: 1, density: 1 },
  { name: 'suburban', home: 0, density: 4 },
  { name: 'dense', home: 2, density: 10 },
] as const;
export const markets = marketsFixture({ offices: OFFICES.flatMap(([bank, county, kind, dollars]) => {
  const copies = kind === 11 ? counties.find(c => c.home === county)?.density ?? 1 : 1;
  return Array.from({ length: copies }, () => [bank, county, kind, dollars / copies] as const);
}) });
export const engine = createEngine(bankConfig, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture(), markets } });
const { catalog } = engine;
const sum = (values: Float64Array) => values.reduce((a, b) => a + b, 0);
const dollars = money.fromDollars;

export function open(seed: string, home: number, bp: number, variant: DecisionPatch = {}) {
  const state = engine.newGame({
    seed, bankName: 'Volume Bank', homeState: home === 2 ? 'NV' : 'CA', homeCounty: home,
    countyDeposits: markets.depositTam.table.columns.tamDeposits?.[home] as number,
    commonStock: dollars(3e6), surplus: dollars(27e6), preOpeningCosts: dollars(1.5e6),
  });
  const result = engine.submitDecisions(state, {
    modes: { staffing: 'manual', marketing: 'manual', technology: 'manual', fees: 'manual' },
    staffing: { hiringFreeze: true }, marketing: { budget: 0 },
    fundingBand: { low: 0, high: 2 }, depositOffsetVsMarket: bp / 10000,
  });
  if (!result.ok) throw Error(JSON.stringify(result.issues));
  if (Object.keys(variant).length) {
    const changed = engine.submitDecisions(state, variant);
    if (!changed.ok) throw Error(JSON.stringify(changed.issues));
  }
  return state;
}

export function measure(state: GameState, months: number) {
  const rows = [];
  const d = state.bank.deposits;
  let expense = 0;
  let base = 0;
  let acquired = 0;
  let runoff = 0;
  let due = 0;
  let renewed = 0;
  let broken = 0;
  let release = 0;
  let cappedMonths = 0;
  let growthHeldMonths = 0;
  let offer = 0;
  const checking = catalog.deposits.findIndex(p => p.id === 'checking_interest');
  for (let m = 0; m < months && !state.failure; m++) {
    const reserved = state.bank.tax.valuationAllowanceInPlace;
    engine.advanceMonth(state);
    if (reserved && !state.bank.tax.valuationAllowanceInPlace) release -= state.bank.tax.deferredExpense;
    if (state.enforcement.held) growthHeldMonths++;
    const s = state.summaries.at(-1);
    if (!s) throw Error('missing close');
    rows.push(reportingMonth(catalog, state.bank.ledger, s));
    expense += sum(d.interest) - sum(d.penalties);
    base += s.deposits;
    offer += d.rate[checking] as number;
    if (state.decisions?.depositRatesCapped) cappedMonths++;
    broken += sum(d.brokenEarly);
    acquired += sum(d.inflow);
    due += sum(d.matured);
    renewed += sum(d.renewed);
    runoff += sum(d.outflow) + sum(d.matured) - sum(d.renewed);
  }
  const s = rows.at(-1);
  const g = state.franchise;
  if (!s || !g || !state.markets) throw Error('missing county');
  const report = financialPeriod(rows);
  const start = (g.counties[0] as number) * catalog.marketSegments;
  const total = sum(state.markets.segments.subarray(start, start + catalog.marketSegments));
  const byKind = catalog.depositKinds.map(kind => catalog.deposits.reduce((held, p, i) => held + (p.type === kind ? d.balance[i] as number : 0), 0));
  return {
    officeCount: g.branches[0], staff: sum(state.staff.headcount), satisfaction: Array.from(state.satisfaction.score),
    meanCheckingOffer: offer / rows.length, cappedMonths, growthHeldMonths, broken, months: rows.length, failure: state.failure, deposits: s.deposits, share: g.deposits.reduce((a, b) => a + b,0) / total,
    byKind, products: Object.fromEntries(catalog.deposits.map((p, i) => [p.id, d.balance[i]])), segmentsDollars: [...g.deposits], rateMoney: sum(d.rateBalance), acquired, runoff, due, renewed,
    expense, cost: base > 0 ? 12 * expense / base : null, policy: state.rates.fedFunds,
    quotes: Object.fromEntries(catalog.deposits.map((p, i) => [p.id, d.rate[i]])), surveyed: g.surveyRange, cash: s.cash, securities: s.securities, loans: s.loans,
    leverage: s.leverageRatio, pretax: report.pretaxIncome, net: report.netIncome, release, roa: report.returnOnAssets,
    netOfRelease: report.netIncome - release, tax: report.tax, assets: s.totalAssets, exposure: state.bank.tax.valuationAllowance,
  };
}

/** One fully perceived household CD quote against a fixed field. No compounding,
 * staffing changes, marketing, mandates or differences in product mix. Dollars. */
export function fixedField(seed: string, home: number) {
  const state = open(seed, home, 0);
  engine.advanceMonth(state);
  if (!state.franchise) throw Error('missing field');
  const market = state.franchise.depositMarket;
  const segment = 'consumerTime';
  const at = catalog.depositSegments.findIndex(s => s.id === segment) * DEPOSIT_MARKET.length;
  const held = countyBranchHeld(state.franchise, 0, catalog.marketSegments);
  const local = market[at + DM.localRate] as number;
  return [-50, 0, 25, 50, 100, 225].map(bp => {
    const own = guestDepositPull(bankConfig.marketDynamics, segment, market, at, 0, local + bp / 10000, 1, held);
    return { bp, local, pull: own.pull, gain: guestDepositGain(market, at, 0, own) };
  });
}
