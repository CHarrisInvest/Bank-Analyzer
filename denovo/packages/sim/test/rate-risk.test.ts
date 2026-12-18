import { currentIncome } from '../src/bank/rate-risk';
import { bankConfig, funnelConfig, marketDynamicsConfig, rateRiskConfig, type RateScenario } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  accrueDepositInterest,
  accrueLoanInterest,
  applyDepositFlows,
  beginDepositMonth,
  beginLoanMonth,
  benchmarkKey,
  buildCatalog,
  bulletPrice,
  buySecurities,
  capitalize,
  cashBalance,
  checkAssumptions,
  checkBank,
  closePeriod,
  createEngine,
  createLoanPlan,
  createPlayerBank,
  curveKey,
  defaultLoanTerms,
  DM,
  DEPOSIT_MARKET,
  economicValue,
  followPolicyRate,
  depositAnchors,
  segmentLags,
  surveyLags,
  buildFranchiseModel,
  gapReport,
  geometric,
  houseDepositAssumptions,
  houseRateRiskLimits,
  incomeWork,
  keyRate,
  lineIsAsset,
  loanParams,
  marketRatesFromMacro,
  money,
  monthsToQuarter,
  netAssets,
  originateLoans,
  planLoans,
  portfolioValue,
  provideForLoans,
  RATE_LINES,
  rateLimitIds,
  rateMoneyAssumptions,
  ratePositions,
  rateRiskStanding,
  runOffLoans,
  recordDepositDecay,
  runoffCurve,
  scheduledPrincipalShare,
  securityPoolPrice,
  shockedRates,
  staticIncome,
  totalAssets,
  totalDeposits,
  worth,
  type GameState,
  type MarketRates,
  type NewGameSetup,
  type PlayerBank,
  type Position,
} from '../src/index';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { marketsFixture } from './markets-fixture';

const catalog = buildCatalog(bankConfig);
const config = rateRiskConfig;
const $ = money.fromDollars;
const S = catalog.depositSegments.length;
const rates: MarketRates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const scenario = (id: string): RateScenario => {
  const found = config.scenarios.find((entry) => entry.id === id);
  if (!found) throw new Error(`no scenario ${id}`);
  return found;
};
const loan = (id: string) => catalog.loans.findIndex((p) => p.id === id);
const deposit = (id: string) => catalog.deposits.findIndex((p) => p.id === id);
const segment = (id: string) => catalog.depositSegments.findIndex((entry) => entry.id === id);
const security = (id: string) => catalog.securities.findIndex((c) => c.id === id);
const line = (id: (typeof RATE_LINES)[number]) => RATE_LINES.indexOf(id);
const house = houseDepositAssumptions(catalog);
const sum = (values: ArrayLike<number>) => Array.from(values).reduce((a, b) => a + b, 0);

function newBank(): PlayerBank {
  const bank = createPlayerBank(catalog, 'Test Bank');
  capitalize(catalog, bank, { commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
  return bank;
}
/** The bank's positions at the end of month 0, on the house's assumptions. */
const positionsOf = (bank: PlayerBank, at: MarketRates = rates, assumptions = house) => ratePositions(catalog, bank, at, 1, assumptions, 36);
const of = (positions: readonly Position[], id: (typeof RATE_LINES)[number]) => positions.filter((position) => position.line === line(id));
/** Net interest income over a span with the balance sheet held, under a scenario or with rates unmoved. */
const income = (positions: readonly Position[], months: number, id: string | null = null, at: MarketRates = rates) => staticIncome(catalog, positions, incomeWork(positions, months), at, months, id === null ? null : scenario(id));
/** The term sheet with the options named. */
function terms(...picks: readonly (readonly [string, string, string])[]): number[] {
  const chosen = defaultLoanTerms(catalog, catalog.loans.length);
  for (const [product, termId, optionId] of picks) {
    const k = catalog.terms.findIndex((entry) => entry.id === termId);
    chosen[loan(product) * catalog.terms.length + k] = funnelConfig.terms[k]?.options.findIndex((entry) => entry.id === optionId) ?? -1;
  }
  return chosen;
}
/** A bank that lent $1 million of each product named in month 0, on the terms given, and closed the month. */
function lent(products: readonly string[], chosen: number[] = terms()): PlayerBank {
  const bank = newBank();
  const plan = createLoanPlan(catalog);
  planLoans(catalog, rates, { countyDeposits: 0, monthsOpen: 0 }, { pricingLevel: catalog.loans.map(() => 3), standardsLevel: catalog.loans.map(() => 3), terms: chosen, offered: catalog.loans.map((p) => products.includes(p.id)) }, plan, catalog.loans.map(() => $(10_000_000)));
  beginLoanMonth(catalog, bank.loans, bank.ledger, 0, true, loanParams(catalog, rates));
  originateLoans(catalog, bank.loans, bank.ledger, 0, plan.volume, plan.coupon, plan.spread, plan);
  // A loan made this month repays nothing in it, and has its whole schedule ahead of it from the next.
  runOffLoans(catalog, bank.loans, bank.ledger, 0, loanParams(catalog, rates));
  provideForLoans(catalog, bank.loans, bank.ledger, 0);
  accrueLoanInterest(catalog, bank.loans, bank.ledger, 0);
  closePeriod(catalog.chart, bank.ledger);
  expect(checkBank(catalog, bank)).toEqual([]);
  return bank;
}
/** A bank with deposits on its books: `[product, kind of depositor, dollars, dollars of it that came for the rate]`. */
function funded(holdings: readonly (readonly [string, string, number, number?])[], rate = 0.02): PlayerBank {
  const bank = newBank();
  const cells = () => new Float64Array(catalog.deposits.length * S);
  const inflow = cells();
  const rateIn = cells();
  for (const [id, who, dollars, forRate] of holdings) {
    inflow[deposit(id) * S + segment(who)] = $(dollars);
    rateIn[deposit(id) * S + segment(who)] = $(forRate ?? 0);
  }
  catalog.deposits.forEach((p, i) => (bank.deposits.rate[i] = p.type === 'nib' ? 0 : rate));
  beginDepositMonth(catalog, bank.deposits, bank.ledger, 0, new Float64Array(catalog.deposits.length));
  applyDepositFlows(catalog, bank.deposits, bank.ledger, 0, inflow, cells(), { rateIn });
  accrueDepositInterest(catalog, bank.deposits, bank.ledger, 0);
  closePeriod(catalog.chart, bank.ledger);
  expect(checkBank(catalog, bank)).toEqual([]);
  return bank;
}

describe('how a balance runs down, and what it is worth', () => {
  /** What the payments of a balance are worth, added up month by month from how it runs down. */
  function monthByMonth(coupon: number, marketYield: number, payments: number, quiet: number, smm: number, until: number): number {
    const months = Number.isFinite(until) ? until : quiet + payments;
    const owed = runoffCurve(coupon, payments, quiet, smm, until, months, new Float64Array(months + 1));
    let value = 0;
    let discount = 1;
    for (let t = 1; t <= months; t++) {
      discount /= 1 + marketYield / 12;
      // The month's interest on what was owed, and what was repaid; whatever is left at the last month is repaid then.
      const left = t === months ? 0 : (owed[t] as number);
      value += discount * ((owed[t - 1] as number) * (1 + coupon / 12) - left);
    }
    return value;
  }

  it('runs a loan of level payments down as its payments do', () => {
    const owed = runoffCurve(0.06, 60, 0, 0.01, Infinity, 60, new Float64Array(61));
    let left = 1;
    for (let t = 0; t <= 60; t++) {
      expect(owed[t]).toBeCloseTo(left, 12);
      left *= (1 - scheduledPrincipalShare(0.06, 60 - t)) * (1 - 0.01);
    }
    expect(owed[60]).toBe(0);
    // Interest only for a year, then repaid over two; and nothing owed from the month it comes due.
    const quiet = runoffCurve(0.06, 24, 12, 0, 30, 40, new Float64Array(41));
    expect(Array.from(quiet.subarray(0, 13))).toEqual(new Array(13).fill(1));
    expect(quiet[13]).toBeCloseTo(1 - scheduledPrincipalShare(0.06, 24), 12);
    expect(quiet[29]).toBeGreaterThan(0);
    expect(Array.from(quiet.subarray(30))).toEqual(new Array(11).fill(0));
    // No schedule: a bond until it is due, a deposit that leaves a little each month.
    expect(Array.from(runoffCurve(0.04, Infinity, 0, 0, 3, 5, new Float64Array(6)))).toEqual([1, 1, 1, 0, 0, 0]);
    expect(runoffCurve(0, Infinity, 0, 0.1, Infinity, 2, new Float64Array(3))[2]).toBeCloseTo(0.81, 12);
    // A rate of nothing: the schedule is a straight line.
    expect(runoffCurve(0, 10, 0, 0, Infinity, 10, new Float64Array(11))[4]).toBeCloseTo(0.6, 12);
    // What is due at once is not owed even now.
    expect(runoffCurve(0.05, 12, 0, 0, 0, 2, new Float64Array(3))[0]).toBe(0);
  });

  it('values a bond as the securities book does, and a pool likewise', () => {
    for (const [coupon, marketYield, months] of [[0.04, 0.05, 36], [0.05, 0.03, 120], [0, 0.04, 12], [0.04, 0, 12], [0.03, 0.03, 60]] as const) {
      expect(worth(coupon, marketYield, Infinity, 0, 0, months)).toBeCloseTo(bulletPrice(coupon, marketYield, months), 12);
    }
    for (const [coupon, marketYield, months, smm] of [[0.06, 0.05, 360, 0.005], [0.03, 0.06, 180, 0.01], [0.05, 0.05, 60, 0.02], [0.04, 0.07, 359, 0]] as const) {
      expect(worth(coupon, marketYield, months, 0, smm, Infinity)).toBeCloseTo(securityPoolPrice(coupon, marketYield, months, smm), 12);
    }
    // At its own coupon anything is worth what is owed; and what is due at once is worth what is owed whatever the yield.
    expect(worth(0.05, 0.05, 120, 12, 0.01, 60)).toBeCloseTo(1, 12);
    expect(worth(0.09, 0.02, 120, 0, 0, 0)).toBe(1);
    expect(geometric(0, 7)).toBe(7);
    expect(geometric(-0.5, 3)).toBeCloseTo(1.75, 12);
    expect(geometric(-1, 3)).toBe(1);
  });

  it('values a balance at what its payments come to, month by month, whatever its terms', () => {
    fc.assert(
      fc.property(fc.double({ min: 0.001, max: 0.15, noNaN: true }), fc.double({ min: 0.001, max: 0.15, noNaN: true }), fc.integer({ min: 1, max: 360 }), fc.integer({ min: 0, max: 36 }), fc.double({ min: 0, max: 0.08, noNaN: true }), fc.option(fc.integer({ min: 1, max: 400 }), { nil: Infinity }), (coupon, marketYield, payments, quiet, smm, until) => {
        const closed = worth(coupon, marketYield, payments, quiet, smm, until);
        const added = monthByMonth(coupon, marketYield, payments, quiet, smm, Math.min(until, quiet + payments));
        expect(Math.abs(closed - added)).toBeLessThan(1e-9 * Math.max(1, Math.abs(added)));
      }),
      { numRuns: 300 },
    );
  });

  it('holds at the edges: no coupon, no yield, neither, and nothing prepaid', () => {
    for (const [coupon, marketYield, payments, quiet, smm, until] of [
      [0, 0.05, 120, 0, 0.01, Infinity],
      [0.05, 0, 120, 0, 0.01, Infinity],
      [0, 0, 120, 6, 0, 60],
      [1e-12, 0.04, 360, 0, 0.004, 120],
      [0.04, 1e-12, 360, 12, 0, Infinity],
      [0.06, 0.06, 1, 0, 0, Infinity],
      [0.07, 0.02, 240, 0, 1, Infinity],
      [0.02, 0.05, Infinity, 0, 1 / 84, 180],
    ] as const) {
      const horizon = Number.isFinite(payments) ? Math.min(until, quiet + payments) : until;
      expect(worth(coupon, marketYield, payments, quiet, smm, until), `${coupon}, ${marketYield}, ${payments}`).toBeCloseTo(monthByMonth(coupon, marketYield, payments, quiet, smm, horizon), 10);
    }
  });
});

describe('a move in market rates', () => {
  it('moves every rate at once and takes none below nothing', () => {
    const up = shockedRates(catalog, rates, scenario('up200'));
    expect(up.fedFunds).toBeCloseTo(rates.fedFunds + 0.02, 12);
    expect(up.prime).toBeCloseTo(rates.prime + 0.02, 12);
    expect(up.mortgage30y).toBeCloseTo(rates.mortgage30y + 0.02, 12);
    up.curveYields.forEach((y, i) => expect(y).toBeCloseTo((rates.curveYields[i] as number) + 0.02, 12));
    const down = shockedRates(catalog, rates, scenario('down400'));
    expect(down.fedFunds).toBe(0);
    expect(down.prime).toBeCloseTo(rates.prime - 0.04, 12);
    expect(down.mortgage30y).toBeCloseTo(rates.mortgage30y - 0.04, 12);
    expect(Math.min(...down.curveYields)).toBe(0);
  });

  it('reaches a ramp by so much a month, and turns a twist about the middle of the curve', () => {
    const ramp = scenario('rampUp200');
    expect(shockedRates(catalog, rates, ramp, 0).fedFunds).toBe(rates.fedFunds);
    expect(shockedRates(catalog, rates, ramp, 3).fedFunds).toBeCloseTo(rates.fedFunds + 0.005, 12);
    expect(shockedRates(catalog, rates, ramp, 12).fedFunds).toBeCloseTo(rates.fedFunds + 0.02, 12);
    expect(shockedRates(catalog, rates, ramp, 30).fedFunds).toBeCloseTo(rates.fedFunds + 0.02, 12);
    const flat = shockedRates(catalog, rates, scenario('flattener'));
    const move = (months: number) => keyRate(flat, curveKey(months)) - keyRate(rates, curveKey(months));
    expect(flat.fedFunds - rates.fedFunds).toBeCloseTo(0.01, 12);
    expect(move(3)).toBeCloseTo(0.01, 12);
    expect(move(120)).toBeCloseTo(-0.01, 12);
    expect(move(360)).toBeCloseTo(-0.01, 12);
    expect(flat.mortgage30y - rates.mortgage30y).toBeCloseTo(-0.01, 12);
    // The five-year point lies a little short of half way from three months to ten years.
    expect(move(60)).toBeCloseTo(0.01 - (0.02 * 57) / 117, 12);
    const steep = shockedRates(catalog, rates, scenario('steepener'));
    expect(steep.fedFunds - rates.fedFunds).toBeCloseTo(-0.01, 12);
    expect(keyRate(steep, curveKey(120)) - keyRate(rates, curveKey(120))).toBeCloseTo(0.01, 12);
  });

  it('names each market rate a balance is priced off', () => {
    expect(keyRate(rates, benchmarkKey('fedFunds'))).toBe(rates.fedFunds);
    expect(keyRate(rates, benchmarkKey('iorb'))).toBe(rates.iorb);
    expect(keyRate(rates, benchmarkKey('sofr'))).toBe(rates.sofr);
    expect(keyRate(rates, benchmarkKey('prime'))).toBe(rates.prime);
    expect(keyRate(rates, benchmarkKey('mortgage30y'))).toBe(rates.mortgage30y);
    expect(keyRate(rates, benchmarkKey('ust5y'))).toBeCloseTo(0.0421, 12);
    expect(benchmarkKey('ust10y')).toBe(120);
    // The month before a quarter begins is one month from the cohorts' next move; the first month of a quarter is three.
    expect([0, 1, 2, 3, 4, 5].map(monthsToQuarter)).toEqual([1, 3, 2, 1, 3, 2]);
  });
});

describe('a bank that holds only its owners’ money in cash', () => {
  const bank = newBank();
  const positions = positionsOf(bank);

  it('has one position, repricing at once, and earns whatever the overnight rate pays', () => {
    expect(positions).toHaveLength(1);
    expect(positions[0]).toMatchObject({ line: line('cash'), amount: cashBalance(catalog, bank), rate: rates.iorb, floats: true, until: 0, valued: false });
    const report = gapReport(catalog, positions, true);
    expect(report.assets[0]).toBe(cashBalance(catalog, bank));
    expect(sum(report.assets)).toBe(cashBalance(catalog, bank));
    expect(sum(report.liabilities)).toBe(0);
    expect(report.cumulative.at(-1)).toBe(cashBalance(catalog, bank));
    const cash = cashBalance(catalog, bank);
    expect(income(positions, 12)).toBeCloseTo(cash * rates.iorb, 4);
    expect(income(positions, 24)).toBeCloseTo(2 * cash * rates.iorb, 4);
    // Every month of the year at the new rate; half of the move on average over the year of a ramp.
    expect(income(positions, 12, 'up100')).toBeCloseTo(cash * (rates.iorb + 0.01), 4);
    expect(income(positions, 12, 'down200')).toBeCloseTo(cash * (rates.iorb - 0.02), 4);
    expect(income(positions, 12, 'rampUp200')).toBeCloseTo(cash * (rates.iorb + (0.02 * (1 + 2 + 3 + 4 + 5 + 6 + 7 + 8 + 9 + 10 + 11 + 12)) / 144), 4);
    expect(income(positions, 24, 'rampUp200')).toBeCloseTo(income(positions, 12, 'rampUp200') + cash * (rates.iorb + 0.02), 4);
    expect(() => staticIncome(catalog, positions, incomeWork(positions, 12), rates, 24, null)).toThrow(/at most 12 months/);
  });

  it('is worth its equity whatever rates do, and is judged against no limit', () => {
    const equity = netAssets(catalog, bank.ledger.balances);
    for (const id of [null, 'up300', 'down300', 'flattener']) expect(economicValue(catalog, bank, positions, rates, id === null ? null : scenario(id))).toBe(equity);
    expect(() => economicValue(catalog, bank, positions, rates, scenario('rampUp100'))).toThrow(/not along a ramp/);
    const standing = rateRiskStanding(catalog, bank, positions, rates, houseRateRiskLimits(catalog));
    // A fall of three points would take most of its income, and no limit is outside: it has no deposits.
    expect(standing.change[2]).toBeCloseTo(-0.03 / rates.iorb, 6);
    expect(standing.judged).toBe(false);
    expect(standing.outside.every((outside) => !outside)).toBe(true);
    expect(standing.outside).toHaveLength(rateLimitIds(catalog).length);
    expect(rateLimitIds(catalog)).toEqual(['netInterestIncome.100', 'netInterestIncome.200', 'netInterestIncome.300', 'economicValue.100', 'economicValue.200', 'economicValue.300']);
  });
});

describe('securities, as interest-rate risk sees them', () => {
  it('puts a bond where it comes due, and takes its worth from the securities book', () => {
    const bank = newBank();
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: security('ust_note'), designation: 'afs', maturityMonths: 36, amount: $(10_000_000) });
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: security('ust_note'), designation: 'htm', maturityMonths: 120, amount: $(5_000_000) });
    const positions = positionsOf(bank);
    const held = of(positions, 'securities');
    expect(held.map((position) => [position.amount, position.until])).toEqual([[$(10_000_000), 35], [$(5_000_000), 119]]);
    const report = gapReport(catalog, positions, true);
    const B = config.buckets.length;
    const row = Array.from(report.amounts.subarray(line('securities') * B, (line('securities') + 1) * B));
    expect(row[config.buckets.findIndex((bucket) => bucket.toMonths === 36)]).toBe($(10_000_000));
    expect(row[config.buckets.findIndex((bucket) => bucket.toMonths === 120)]).toBe($(5_000_000));
    // Both designations lose worth when rates rise, whatever the books carry them at.
    const base = economicValue(catalog, bank, positions, rates, null);
    const up = economicValue(catalog, bank, positions, rates, scenario('up200'));
    const moved = portfolioValue(catalog, bank.securities, shockedRates(catalog, rates, scenario('up200')), true) - portfolioValue(catalog, bank.securities, rates, true);
    expect(moved).toBeLessThan(0);
    expect(up - base).toBe(moved);
    // Income: nothing of them reprices within the year, so only the cash does.
    const cash = cashBalance(catalog, bank);
    expect(income(positions, 12, 'up100') - income(positions, 12)).toBeCloseTo(cash * 0.01, 4);
  });

  it('runs a pool down by its payments and the pace it would keep to', () => {
    const bank = newBank();
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: security('agency_mbs_30'), designation: 'afs', maturityMonths: 360, amount: $(10_000_000) });
    const [pool] = of(positionsOf(bank), 'securities');
    expect(pool).toMatchObject({ payments: 360, until: Infinity, floats: false });
    expect(pool?.smm).toBeGreaterThan(0);
    const report = gapReport(catalog, positionsOf(bank), true);
    const B = config.buckets.length;
    const row = Array.from(report.amounts.subarray(line('securities') * B, (line('securities') + 1) * B));
    // It comes back a little in every span of time, and all of it in the end.
    expect(row[0]).toBe(0);
    for (let b = 1; b < B; b++) expect(row[b]).toBeGreaterThan(0);
    expect(sum(row)).toBeCloseTo($(10_000_000), 2);
  });
});

describe('loans, as interest-rate risk sees them', () => {
  it('reprices a floating loan at once and a fixed one as it is repaid, and ties to what is owed', () => {
    const bank = lent(['ci_line', 'ci_term', 'cre_owner_occ']);
    const positions = positionsOf(bank);
    const loans = positions.filter((position) => (RATE_LINES[position.line] ?? '').startsWith('loans.'));
    let owed = 0;
    for (let cell = 0; cell < bank.loans.grid.cells; cell++) owed += bank.loans.grid.balance[cell] as number;
    expect(sum(loans.map((position) => position.amount))).toBeCloseTo(owed, 4);
    const report = gapReport(catalog, positions, true);
    const B = config.buckets.length;
    const business = Array.from(report.amounts.subarray(line('loans.commercial') * B, (line('loans.commercial') + 1) * B));
    const lines = sum(of(positions, 'loans.commercial').filter((position) => position.floats).map((position) => position.amount));
    const termLoans = sum(of(positions, 'loans.commercial').filter((position) => !position.floats).map((position) => position.amount));
    expect(lines).toBeGreaterThan(0);
    expect(business[0]).toBeCloseTo(lines, 4);
    // A five-year loan of level payments: a little over a sixth repaid in each of its first years, nothing left after five.
    const within = (months: number) => sum(business.slice(1, config.buckets.findIndex((bucket) => bucket.toMonths === months) + 1));
    expect(within(12) / termLoans).toBeGreaterThan(0.2);
    expect(within(12) / termLoans).toBeLessThan(0.35);
    expect(within(60) / termLoans).toBeCloseTo(1, 6);
    // A property loan whose rate is fixed five years at a time: everything still owed is priced again at the fifth year, none of it later.
    const property = Array.from(report.amounts.subarray(line('loans.cre') * B, (line('loans.cre') + 1) * B));
    expect(sum(property.slice(config.buckets.findIndex((bucket) => bucket.toMonths === 60) + 1))).toBe(0);
    expect(property[config.buckets.findIndex((bucket) => bucket.toMonths === 60)]).toBeGreaterThan(0.6 * sum(property));
    const fixed = of(positions, 'loans.cre')[0];
    // The quarter the loans were made in is the first of twenty: the rate is set again at the start of the 20th quarter after it, 59 months from the end of this month.
    expect(fixed?.until).toBe(59);
  });

  it('earns more on what floats when rates rise, and holds a floored loan’s income when they fall', () => {
    const plain = positionsOf(lent(['ci_line']));
    const floored = positionsOf(lent(['ci_line'], terms(['ci_line', 'rateFloor', 'atStart'])));
    const lines = (positions: readonly Position[]) => of(positions, 'loans.commercial');
    const owed = (positions: readonly Position[]) => sum(lines(positions).map((position) => position.amount));
    const change = (positions: readonly Position[], id: string) => income(lines(positions), 12, id) - income(lines(positions), 12);
    // To the dollar: a cohort's rate and floor are kept to seven digits.
    expect(change(plain, 'up100')).toBeCloseTo(owed(plain) * 0.01, -2);
    expect(change(plain, 'down200')).toBeCloseTo(-owed(plain) * 0.02, -2);
    expect(change(floored, 'up100')).toBeCloseTo(owed(floored) * 0.01, -2);
    expect(change(floored, 'down200')).toBeCloseTo(0, -2);
    // And the floor is worth something when rates fall: the floored book gains value, the other does not.
    const gain = (bank: PlayerBank) => economicValue(catalog, bank, positionsOf(bank), rates, scenario('down200')) - economicValue(catalog, bank, positionsOf(bank), rates, null);
    expect(gain(lent(['ci_line'], terms(['ci_line', 'rateFloor', 'atStart'])))).toBeGreaterThan(gain(lent(['ci_line'])) + $(1_000));
  });

  it('is less exposed to a rise in rates the more of a fixed-rate loan is lent at a floating one', () => {
    const exposure = (share: 'fixed' | 'mixed' | 'floating') => {
      const bank = lent(['ci_term'], terms(['ci_term', 'rateType', share]));
      const positions = of(positionsOf(bank), 'loans.commercial');
      const owed = sum(positions.map((position) => position.amount));
      return { income: (income(positions, 12, 'up200') - income(positions, 12)) / owed, value: (economicValue(catalog, bank, positionsOf(bank), rates, scenario('up200')) - economicValue(catalog, bank, positionsOf(bank), rates, null)) / owed, floating: sum(positions.filter((position) => position.floats).map((position) => position.amount)) / owed };
    };
    const fixed = exposure('fixed');
    const mixed = exposure('mixed');
    const floating = exposure('floating');
    expect([fixed.floating, mixed.floating, floating.floating].map((share) => Number(share.toFixed(6)))).toEqual([0, 0.5, 1]);
    // What floats earns two points more at once; what is fixed only as it is repaid and lent again.
    expect(floating.income).toBeCloseTo(0.02, 6);
    expect(fixed.income).toBeLessThan(0.004);
    expect(mixed.income).toBeCloseTo((fixed.income + floating.income) / 2, 3);
    // What is fixed loses worth; what floats does not.
    expect(fixed.value).toBeLessThan(-0.02);
    expect(Math.abs(floating.value)).toBeLessThan(1e-9);
    expect(mixed.value).toBeCloseTo(fixed.value / 2, 3);
  });

  it('loses less worth to a rise in rates on a shorter loan, and gains less from a fall where borrowers may refinance freely', () => {
    const value = (chosen: number[], id: string) => {
      const bank = lent(['ci_term'], chosen);
      const positions = positionsOf(bank);
      return (economicValue(catalog, bank, positions, rates, scenario(id)) - economicValue(catalog, bank, positions, rates, null)) / sum(of(positions, 'loans.commercial').map((position) => position.amount));
    };
    expect(value(terms(['ci_term', 'repayment', 'shorter']), 'up200')).toBeGreaterThan(value(terms(), 'up200'));
    expect(value(terms(['ci_term', 'repayment', 'longer']), 'up200')).toBeLessThan(value(terms(), 'up200'));
    // With a penalty fewer refinance when rates fall, so the loans keep their higher rate for longer.
    expect(value(terms(['ci_term', 'prepaymentPenalty', 'stepDown']), 'down300')).toBeGreaterThan(value(terms(), 'down300'));
  });
});

describe('deposits, as interest-rate risk sees them', () => {
  const bank = funded([
    ['dda_consumer', 'consumerTransaction', 40_000_000],
    ['savings', 'consumerSavings', 30_000_000, 6_000_000],
    ['cd_12m', 'consumerTime', 10_000_000],
  ]);
  const positions = positionsOf(bank);
  const shopper = rateMoneyAssumptions(catalog);
  const at = (id: string) => segment(id);

  it('takes a deposit without a term as the bank assumes of it: paid a share of the policy rate’s moves, and staying as long as its kind of depositor does', () => {
    const [checking] = of(positions, 'deposits.nib');
    expect(checking).toMatchObject({ amount: $(40_000_000), rate: 0, floats: true, assumed: true, passUp: 0, passDown: 0, until: config.nonMaturity.longestMonths });
    expect(checking?.smm).toBeCloseTo(1 / (12 * (house.lifeYears[at('consumerTransaction')] as number)), 12);
    const [own, forRate] = of(positions, 'deposits.savings');
    expect(own).toMatchObject({ amount: $(24_000_000), rate: 0.02, passUp: house.betaRising[at('consumerSavings')], passDown: house.betaFalling[at('consumerSavings')] });
    // Money that came for the rate is paid nearly all of a move, and stays a shorter time, whoever holds it.
    expect(forRate).toMatchObject({ amount: $(6_000_000), passUp: shopper.betaRising, passDown: shopper.betaFalling });
    expect(forRate?.smm).toBeCloseTo(1 / (12 * Math.min(shopper.lifeYears, house.lifeYears[at('consumerSavings')] as number)), 12);
    const [certificate] = of(positions, 'deposits.time');
    expect(certificate).toMatchObject({ amount: $(10_000_000), floats: false, until: 11, assumed: false, passUp: house.betaRising[at('consumerTime')] });
    expect(certificate?.rate).toBeCloseTo(0.02, 7);
    expect(sum(positions.filter((position) => !lineIsAsset(position.line)).map((position) => position.amount))).toBe(totalDeposits(catalog, bank.ledger.balances));
    // What a bank opens assuming: its depositors' ordinary turnover, and no life over the house's longest.
    const churn = marketDynamicsConfig.deposits.segments;
    expect(house.lifeYears[at('consumerSavings')]).toBeCloseTo(1 / (churn.consumerSavings?.churnPerYear ?? 1), 12);
    expect(house.lifeYears[at('consumerTransaction')]).toBe(config.nonMaturity.lifeYears.houseMost);
    expect(house.lifeYears[at('wholesale')]).toBe(config.nonMaturity.lifeYears.other);
  });

  it('spreads them over the gap report as assumed, and puts them all at once by contract', () => {
    const B = config.buckets.length;
    const row = (report: ReturnType<typeof gapReport>, id: (typeof RATE_LINES)[number]) => Array.from(report.amounts.subarray(line(id) * B, (line(id) + 1) * B));
    const assumed = gapReport(catalog, positions, true);
    const byContract = gapReport(catalog, positions, false);
    // Checking that pays nothing: none of it follows rates, and it leaves a little in each span; what is left after fifteen years leaves then.
    const checking = row(assumed, 'deposits.nib');
    expect(checking[0]).toBe(0);
    expect(checking.at(-1)).toBe(0);
    for (let b = 1; b < B - 1; b++) expect(checking[b]).toBeGreaterThan(0);
    expect(sum(checking)).toBeCloseTo($(40_000_000), 2);
    expect(row(byContract, 'deposits.nib')[0]).toBe($(40_000_000));
    // Savings: the share that follows rates reprices at once.
    const savings = row(assumed, 'deposits.savings');
    expect(savings[0]).toBeCloseTo($(24_000_000) * (house.betaRising[at('consumerSavings')] as number) + $(6_000_000) * shopper.betaRising, 2);
    expect(row(byContract, 'deposits.savings')[0]).toBe($(30_000_000));
    // A certificate reprices when it comes due, either way.
    expect(row(assumed, 'deposits.time')).toEqual(row(byContract, 'deposits.time'));
    expect(row(assumed, 'deposits.time')[config.buckets.findIndex((bucket) => bucket.toMonths === 12)]).toBe($(10_000_000));
    // The gap is assets less liabilities, and adds up from the first span.
    for (let b = 0; b < B; b++) expect(assumed.gap[b]).toBeCloseTo((assumed.assets[b] as number) - (assumed.liabilities[b] as number), 4);
    expect(assumed.cumulative.at(-1)).toBeCloseTo(sum(assumed.gap), 2);
    expect(byContract.cumulative[0]).toBeLessThan(assumed.cumulative[0] as number);
  });

  it('pays them more when rates rise by their betas, from the month after', () => {
    const deposits = positions.filter((position) => !lineIsAsset(position.line));
    const cost = (id: string | null) => -income(deposits, 12, id);
    const beta = house.betaRising[at('consumerSavings')] as number;
    // Eleven months of the year at the new rate on savings; the certificate renews in its twelfth month, at a rate that followed by its holders' beta.
    const savings = ($(24_000_000) * beta + $(6_000_000) * shopper.betaRising) * 0.01 * (11 / 12);
    const certificate = $(10_000_000) * (house.betaRising[at('consumerTime')] as number) * 0.01 * (1 / 12);
    expect(cost('up100') - cost(null)).toBeCloseTo(savings + certificate, 2);
    // And nothing is paid less than nothing.
    expect(cost('down400')).toBeGreaterThanOrEqual(0);
    expect(cost('down400')).toBeLessThan(cost(null));
  });

  it('is worth more to the bank the higher rates stand: deposits that are paid little are funding below the market’s price', () => {
    const value = (id: string | null) => economicValue(catalog, bank, positions, rates, id === null ? null : scenario(id));
    const equity = netAssets(catalog, bank.ledger.balances);
    expect(value(null)).toBeGreaterThan(equity);
    expect(value('up200')).toBeGreaterThan(value(null));
    expect(value('down200')).toBeLessThan(value(null));
    // A longer assumed life makes them worth more, and more exposed to a fall.
    const longer = { ...house, lifeYears: house.lifeYears.map((years) => years * 2) };
    const stretched = positionsOf(bank, rates, longer);
    expect(economicValue(catalog, bank, stretched, rates, null)).toBeGreaterThan(value(null));
    // A higher assumed beta makes them cost more when rates rise.
    const sharper = positionsOf(bank, rates, { ...house, betaRising: house.betaRising.map(() => 1) });
    expect(income(sharper, 12, 'up200')).toBeLessThan(income(positions, 12, 'up200'));
  });

  it('judges the bank against the board’s limits once it has more deposits than equity', () => {
    const standing = rateRiskStanding(catalog, bank, positions, rates, houseRateRiskLimits(catalog));
    expect(totalDeposits(catalog, bank.ledger.balances)).toBeGreaterThan(netAssets(catalog, bank.ledger.balances));
    expect(standing.judged).toBe(true);
    // All of it in cash against deposits that are paid little of a move: a fall in rates takes its income, and the limits say so.
    expect(standing.income).toBeCloseTo(income(positions, 12), 4);
    expect(standing.change[0]).toBeLessThan(-0.1);
    expect(standing.outside.slice(0, 3)).toEqual([true, true, true]);
    const loose = rateRiskStanding(catalog, bank, positions, rates, { netInterestIncome: [1, 1, 1], economicValue: [1, 1, 1] });
    expect(loose.outside.every((outside) => !outside)).toBe(true);
    expect(loose.change).toEqual(standing.change);
  });

  it('sets what is assumed beside what the deposits have done', () => {
    const check = checkAssumptions(catalog, bank, positions, rates.fedFunds);
    const bearing = $(40_000_000);
    expect(check.assumedBeta).toBeCloseTo(($(24_000_000) * (house.betaRising[at('consumerSavings')] as number) + $(6_000_000) * shopper.betaRising + $(10_000_000) * (house.betaRising[at('consumerTime')] as number)) / bearing, 12);
    expect(check.realizedBeta).toBeNull();
    expect(check.realizedDecay).toBeNull();
    expect(check.off).toEqual([false, false]);
    // A year in which a quarter of the deposits without a term left each year, where the assumed lives have a seventh leaving.
    const watched = structuredClone(bank);
    for (let month = 0; month < 12; month++) {
      watched.deposits.outflow.fill(0);
      watched.deposits.inflow.fill(0);
      watched.deposits.outflow[deposit('dda_consumer')] = Math.round($(40_000_000) / 48);
      watched.deposits.outflow[deposit('savings')] = Math.round($(30_000_000) / 48);
      watched.deposits.inflow[deposit('dda_consumer')] = Math.round($(40_000_000) / 48);
      watched.deposits.inflow[deposit('savings')] = Math.round($(30_000_000) / 48);
      recordDepositDecay(catalog, watched.rateRisk, watched.deposits);
    }
    expect(watched.rateRisk.observed).toBe(12);
    expect(watched.rateRisk.decay * 12).toBeCloseTo(0.25, 6);
    const later = checkAssumptions(catalog, watched, positions, rates.fedFunds);
    expect(later.realizedDecay).toBeCloseTo(0.25, 6);
    expect(later.assumedDecay).toBeLessThan(0.25 / (1 + config.nonMaturity.divergence.decay));
    expect(later.off).toEqual([false, true]);
    // The policy rate has since risen a point and a half from where it turned, and the bank's deposits cost what they did: nothing like the beta assumed.
    watched.deposits.record.turnMonth = 0;
    watched.deposits.record.turnPolicyRate = rates.fedFunds - 0.015;
    watched.deposits.record.turnCostAll = 0.02;
    const moved = checkAssumptions(catalog, watched, positions, rates.fedFunds);
    expect(moved.realizedBeta).toBeCloseTo(0, 6);
    expect(moved.off[0]).toBe(true);
    // A move of half a point says too little to call the assumption out.
    watched.deposits.record.turnPolicyRate = rates.fedFunds - 0.005;
    expect(checkAssumptions(catalog, watched, positions, rates.fedFunds).off[0]).toBe(false);
  });
});

describe('interest-rate risk in a game', () => {
  const frozen = createEngine(bankConfig, { checkInvariants: true });
  const setup = (over: Partial<NewGameSetup> = {}): NewGameSetup => ({ seed: 'RATES-1', bankName: 'Tidewater Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(2_000_000), surplus: $(18_000_000), preOpeningCosts: $(1_000_000), ...over });
  const played = (months: number, change?: (game: GameState) => void): GameState => {
    const game = frozen.newGame(setup({ rates }));
    change?.(game);
    if (months > 0) frozen.advance(game, { target: { months }, stopOn: [] });
    return game;
  };

  it('shows the gap report, each shock, the limits and the assumptions, tied to the bank’s books', () => {
    const game = played(30);
    const view = frozen.rateRisk(game, { dynamic: true });
    expect(view.buckets.map((bucket) => bucket.id)).toEqual(config.buckets.map((bucket) => bucket.id));
    expect(view.lines.map((entry) => entry.id)).toEqual([...RATE_LINES]);
    const assets = sum(view.lines.filter((entry) => entry.asset).map((entry) => entry.amount));
    const liabilities = sum(view.lines.filter((entry) => !entry.asset).map((entry) => entry.amount));
    expect(assets + view.notSensitive.assets).toBeCloseTo(totalAssets(catalog, game.bank.ledger.balances) / 100, 2);
    expect(liabilities + view.notSensitive.liabilities + view.equity).toBeCloseTo(view.totalAssets, 2);
    // Little of a bank's assets is moved by no rate.
    expect(Math.abs(view.notSensitive.assets)).toBeLessThan(0.05 * view.totalAssets);
    for (const entry of view.lines) {
      expect(sum(entry.byBucket), entry.id).toBeCloseTo(entry.amount, 2);
      expect(sum(entry.byContract), entry.id).toBeCloseTo(entry.amount, 2);
    }
    expect(view.gap.cumulative.at(-1)).toBeCloseTo(assets - liabilities, 2);
    expect(view.gapByContract.cumulative.at(-1)).toBeCloseTo(assets - liabilities, 2);
    expect(view.horizons).toEqual([12, 24]);
    expect(view.scenarios.map((entry) => entry.id)).toEqual(config.scenarios.map((entry) => entry.id));
    for (const entry of view.scenarios) {
      expect(entry.income).toHaveLength(2);
      expect(entry.value === null).toBe(entry.kind === 'ramp');
      // A game whose rates are frozen has no economy to lay a move over.
      expect(entry.dynamic).toBeNull();
    }
    expect(view.base.dynamic).toBeNull();
    // A move of two points does about twice what one does, each way.
    const change = (id: string) => view.scenarios.find((entry) => entry.id === id)?.income[0]?.change ?? 0;
    expect(change('up200')).toBeCloseTo(2 * change('up100'), -2);
    expect(Math.sign(change('up100'))).toBe(-Math.sign(change('down100')));
    expect(view.limits.map((limit) => limit.id)).toEqual(rateLimitIds(catalog));
    for (const limit of view.limits) expect(limit.worst).toBe(Math.min(limit.up ?? 0, limit.down ?? 0));
    expect(view.indicator.scenario).toBe('up100');
    expect(view.indicator.change).toBe(change('up100'));
    expect(view.indicator.loansWithinYear).toBeGreaterThan(0);
    expect(view.indicator.loansWithinYear).toBeLessThan(1);
    expect(view.indicator.depositBeta).toBeGreaterThan(0.1);
    expect(view.indicator.depositBeta).toBeLessThan(0.9);
    expect(view.assumptions.segments.map((entry) => entry.id)).toEqual(catalog.depositSegments.map((entry) => entry.id));
    expect(sum(view.assumptions.segments.map((entry) => entry.balance)) + view.assumptions.rateMoney.balance).toBeCloseTo(sum(view.lines.filter((entry) => entry.id.startsWith('deposits.') && entry.id !== 'deposits.time').map((entry) => entry.amount)), 2);
    // Watched from the first month the bank began with deposits.
    expect(game.bank.rateRisk.observed).toBe(29);
    expect(view.assumptions.realizedDecay).toBeCloseTo(game.bank.rateRisk.decay * 12, 12);
  });

  it('tells the player in the month the bank goes outside a limit, and not again while it stays there', () => {
    const game = played(0, (state) => expect(frozen.submitDecisions(state, { rateRiskLimits: { netInterestIncome: { '100': 0.01, '200': 0.01, '300': 0.01 }, economicValue: { '100': 0.01 } } })).toEqual({ ok: true, issues: [] }));
    const told: string[][] = [];
    for (let month = 0; month < 36; month++) {
      frozen.advanceMonth(game);
      told.push(game.alerts.filter((alert) => alert.kind === 'rateRiskLimitBreached').map((alert) => alert.policy ?? ''));
    }
    const ids = rateLimitIds(catalog);
    // No limit is judged while the bank has no more deposits than equity.
    const first = told.findIndex((month) => month.length > 0);
    expect(first).toBeGreaterThan(0);
    const all = told.flat();
    expect(all.length).toBeGreaterThan(0);
    for (const id of all) expect(ids).toContain(id);
    // The flags the game keeps are where the bank last stood.
    const view = frozen.rateRisk(game);
    expect(Array.from(game.bank.rateRisk.breached)).toEqual(view.limits.map((limit) => (limit.outside ? 1 : 0)));
    const outside = view.limits.filter((limit) => limit.outside);
    expect(outside.length).toBeGreaterThan(0);
    for (const limit of outside) {
      expect(limit.worst).toBeLessThan(-limit.limit);
      // Told once for each time it went outside: never twice in a row.
      for (let month = 1; month < told.length; month++) expect(told[month]?.includes(limit.id) && told[month - 1]?.includes(limit.id)).toBe(false);
    }
    const alert = game.alerts.find((entry) => entry.kind === 'rateRiskLimitBreached');
    if (alert) expect(alert.ratio).toBeLessThan(0);
    // With the limits set as wide as they go, the bank is inside them all the month after.
    expect(frozen.submitDecisions(game, { rateRiskLimits: { netInterestIncome: { '100': 1, '200': 1, '300': 1 }, economicValue: { '100': 1, '200': 1, '300': 1 } } }).ok).toBe(true);
    frozen.advanceMonth(game);
    expect(Array.from(game.bank.rateRisk.breached)).toEqual([0, 0, 0, 0, 0, 0]);
    // A forecast measures nothing for an alert, and leaves the game as it was.
    const before = frozen.hash(game);
    expect(frozen.forecast(game, { months: 12 }).months).toHaveLength(12);
    expect(frozen.hash(game)).toBe(before);
  });

  it('checks a change to the limits and the assumptions, lists it, and keeps it in a save', () => {
    const game = played(1);
    const refused = (patch: Parameters<typeof frozen.submitDecisions>[1]) => frozen.submitDecisions(game, patch).issues.map((issue) => `${issue.control}: ${issue.code}`);
    expect(refused({ rateRiskLimits: { netInterestIncome: { '250': 0.1 } } })).toEqual(['rateRiskLimits.netInterestIncome.250: unknown']);
    expect(refused({ rateRiskLimits: { netInterestIncome: { '100': 0 } } })).toEqual(['rateRiskLimits.netInterestIncome.100: outOfRange']);
    expect(refused({ rateRiskLimits: { somethingElse: { '100': 0.1 } } as never })).toEqual(['rateRiskLimits.somethingElse: unknown']);
    expect(refused({ depositAssumptions: { lifeYears: { nobody: 3 } } })).toEqual(['depositAssumptions.lifeYears.nobody: unknown']);
    expect(refused({ depositAssumptions: { lifeYears: { consumerSavings: 40 } } })).toEqual(['depositAssumptions.lifeYears.consumerSavings: outOfRange']);
    expect(refused({ depositAssumptions: { betaRising: { consumerSavings: 1.2 } } })).toEqual(['depositAssumptions.betaRising.consumerSavings: outOfRange']);
    // Nothing of a patch that is refused is kept.
    expect(game.settings.rateRiskLimits).toEqual(houseRateRiskLimits(catalog));
    expect(game.settings.depositAssumptions).toEqual(house);
    expect(frozen.submitDecisions(game, { rateRiskLimits: { economicValue: { '200': 0.3 } }, depositAssumptions: { lifeYears: { consumerSavings: 4 }, betaRising: { consumerSavings: 0.5 }, betaFalling: { consumerSavings: 0.4 } } }).ok).toBe(true);
    frozen.advanceMonth(game);
    expect(game.changes.filter((change) => change.control.startsWith('rateRiskLimit.') || change.control.startsWith('depositAssumption.')).map((change) => [change.control, change.from, change.to, change.mode, change.area])).toEqual([
      ['rateRiskLimit.economicValue.200', 0.25, 0.3, 'manual', 'rateRisk'],
      ['depositAssumption.lifeYears.consumerSavings', String(house.lifeYears[segment('consumerSavings')]), '4', 'manual', 'rateRisk'],
      ['depositAssumption.betaRising.consumerSavings', 0.35, 0.5, 'manual', 'rateRisk'],
      ['depositAssumption.betaFalling.consumerSavings', 0.25, 0.4, 'manual', 'rateRisk'],
    ]);
    const view = frozen.rateRisk(game);
    expect(view.limits.find((limit) => limit.id === 'economicValue.200')?.limit).toBe(0.3);
    expect(view.assumptions.segments.find((entry) => entry.id === 'consumerSavings')).toMatchObject({ lifeYears: 4, betaRising: 0.5, betaFalling: 0.4, house: { betaRising: 0.35, betaFalling: 0.25 } });
    const reopened = frozen.load(frozen.save(game));
    expect(frozen.hash(reopened)).toBe(frozen.hash(game));
    expect(reopened.settings.depositAssumptions.lifeYears[segment('consumerSavings')]).toBe(4);
    expect(reopened.bank.rateRisk).toEqual(game.bank.rateRisk);
    // A save whose book of interest-rate risk is of another shape is refused.
    const odd = structuredClone(game);
    odd.bank.rateRisk.breached = new Uint8Array(2);
    expect(() => frozen.load(frozen.save(odd))).toThrow(/different shape \(rateRisk/);
  });
});

describe('net interest income as the forecast has it', () => {
  const engine = createEngine(bankConfig, { checkInvariants: true, assets: fixtureAssets() });
  const game = engine.newGame({ seed: 'RATES-2', bankName: 'Tidewater Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
  engine.advance(game, { target: { months: 18 }, stopOn: [] });
  const fedFunds = engine.catalog.macro.layout.at.fedFundsEffective;
  const count = engine.catalog.macro.layout.count;
  const { twist } = config;
  const policy = (path: { readonly values: Float64Array } | null, month: number) => path?.values[month * count + fedFunds] ?? NaN;

  it('lays a move in rates over the consensus', () => {
    const consensus = engine.forecast(game, { months: 24 }).economy;
    const up = engine.forecast(game, { months: 24, scenario: { rates: { move: scenario('up200'), twist } } }).economy;
    const ramp = engine.forecast(game, { months: 24, scenario: { rates: { move: scenario('rampUp200'), twist } } }).economy;
    const steep = engine.forecast(game, { months: 24, scenario: { rates: { move: scenario('steepener'), twist } } }).economy;
    for (const month of [0, 5, 23]) expect(policy(up, month) - policy(consensus, month)).toBeCloseTo(0.02, 12);
    expect(policy(ramp, 0) - policy(consensus, 0)).toBeCloseTo(0.02 / 12, 12);
    expect(policy(ramp, 5) - policy(consensus, 5)).toBeCloseTo(0.01, 12);
    expect(policy(ramp, 11) - policy(consensus, 11)).toBeCloseTo(0.02, 12);
    expect(policy(ramp, 23) - policy(consensus, 23)).toBeCloseTo(0.02, 12);
    const tenYear = engine.catalog.macro.layout.yieldAt[engine.catalog.macro.layout.tenors.indexOf(120)] as number;
    expect(policy(steep, 3) - policy(consensus, 3)).toBeCloseTo(-0.01, 12);
    expect((steep?.values[3 * count + tenYear] ?? NaN) - (consensus?.values[3 * count + tenYear] ?? NaN)).toBeCloseTo(0.01, 12);
    // The game's own economy is untouched.
    expect(engine.forecast(game, { months: 24 }).economy?.values).toEqual(consensus?.values);
  });

  it('is the forecast’s own figure, with rates unmoved and under each shock (the roadmap’s "reports tie to forecasts")', () => {
    const view = engine.rateRisk(game, { dynamic: true });
    const total = (months: number, moved?: RateScenario) => engine.forecast(game, { months: 24, ...(moved ? { scenario: { rates: { move: moved, twist } } } : {}) }).months.slice(0, months).reduce((all, month) => all + month.netInterestIncome, 0) / 100;
    expect(view.base.dynamic).toEqual([total(12), total(24)]);
    for (const id of ['up200', 'down100', 'rampUp100', 'flattener']) {
      const entry = view.scenarios.find((found) => found.id === id);
      expect(entry?.dynamic?.map((figure) => figure?.amount), id).toEqual([total(12, scenario(id)), total(24, scenario(id))]);
      expect(entry?.dynamic?.[0]?.change, id).toBeCloseTo(total(12, scenario(id)) - total(12), 6);
    }
    for (const entry of view.scenarios) expect(entry.dynamic).toHaveLength(2);
    // Asked for without the forecasts, the rest of the view is the same.
    const plain = engine.rateRisk(game);
    expect(plain.base.dynamic).toBeNull();
    expect(plain.scenarios.map((entry) => entry.income)).toEqual(view.scenarios.map((entry) => entry.income));
    expect(plain.gap).toEqual(view.gap);
  });
});

describe('a projection of a bank in the county markets', () => {
  it('has the banks of its counties follow the policy rate as their depositors are paid it', () => {
    const assets = { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() };
    const engine = createEngine(bankConfig, { checkInvariants: true, assets });
    const game = engine.newGame({ seed: 'RATES-3', bankName: 'Sycamore Bank', homeState: 'CA', countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
    engine.advance(game, { target: { months: 6 }, stopOn: [] });
    if (!game.franchise || !engine.markets) throw new Error('the game is not in the county markets');
    const model = buildFranchiseModel(engine.catalog, engine.markets);
    const guest = structuredClone(game.franchise);
    const kinds = engine.catalog.depositKinds;
    const savings = kinds.indexOf('savings');
    const time = kinds.indexOf('time');
    // A rise of a point: each kind of account by its depositors' beta, checking that pays nothing not at all.
    followPolicyRate(engine.catalog, model, guest, 0.01);
    expect((guest.survey.savings ?? 0) - (game.franchise.survey.savings ?? 0)).toBeCloseTo(0.01 * (engine.catalog.depositKindBeta.rising[savings] as number), 12);
    expect((guest.survey.time ?? 0) - (game.franchise.survey.time ?? 0)).toBeCloseTo(0.01 * (engine.catalog.depositKindBeta.rising[time] as number), 12);
    expect(guest.survey.nib).toBe(game.franchise.survey.nib);
    expect(engine.catalog.depositKindBeta.rising[savings]).toBeCloseTo(0.35, 12);
    expect(engine.catalog.depositKindBeta.rising[kinds.indexOf('nib')]).toBe(0);
    expect(engine.catalog.depositKindBeta.rising[time]).toBeGreaterThan(engine.catalog.depositKindBeta.falling[time] as number);
    const local = (which: typeof guest, s: number) => which.depositMarket[s * DEPOSIT_MARKET.length + DM.localRate] as number;
    engine.catalog.depositSegments.forEach((entry, s) => {
      if (entry.market) expect(local(guest, s) - local(game.franchise as NonNullable<GameState['franchise']>, s), entry.id).toBeCloseTo(0.01 * entry.betaRising, 12);
    });
    // A fall follows by the betas for a fall, and no rate goes below nothing.
    followPolicyRate(engine.catalog, model, guest, -0.2);
    expect(guest.survey.savings).toBe(0);
    expect(local(guest, 0)).toBe(0);
    // In a forecast on higher rates the bank pays more for its deposits than on the consensus: its markets moved, and its pricing follows them.
    const { twist } = config;
    const paid = (moved?: RateScenario) => {
      const copy = engine.load(engine.save(game));
      engine.submitDecisions(copy, { modes: { depositPricing: 'policy' }, fundingBand: { low: 0, high: 2 } });
      return engine.forecast(copy, { months: 12, ...(moved ? { scenario: { rates: { move: moved, twist } } } : {}) }).months.reduce((all, month) => all + month.netInterestIncome, 0);
    };
    expect(Number.isFinite(paid(scenario('up300')))).toBe(true);
    expect(paid(scenario('up300'))).not.toBe(paid());
  });

  it('has a cut leave them a lag that unwinds a share a month, and starts a projection with what the game\'s banks have left to unwind', () => {
    const assets = { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() };
    const engine = createEngine(bankConfig, { checkInvariants: true, assets });
    const game = engine.newGame({ seed: 'RATES-4', bankName: 'Sycamore Bank', homeState: 'CA', countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
    engine.advance(game, { target: { months: 3 }, stopOn: [] });
    if (!game.franchise || !engine.markets || !game.industry || !engine.industry) throw new Error('the game is not in the county markets');
    // In the game the other banks unwind their own: the bank's record of a lag is empty.
    expect(game.franchise.followLag).toEqual({ kinds: {}, segments: [] });
    const model = buildFranchiseModel(engine.catalog, engine.markets);
    const unwind = bankConfig.industry.behavior.deposits.lagUnwindPerMonth;
    const time = engine.catalog.depositKinds.indexOf('time');
    const { rising, falling } = engine.catalog.depositKindBeta;
    const guest = structuredClone(game.franchise);
    const start = guest.survey.time ?? 0;
    followPolicyRate(engine.catalog, model, guest, -0.01);
    const left = ((rising[time] as number) - (falling[time] as number)) * 0.01;
    expect(left).toBeGreaterThan(0);
    expect(guest.survey.time).toBeCloseTo(start - 0.01 * (falling[time] as number) - unwind * left, 12);
    expect(guest.followLag.kinds.time?.survey).toBeCloseTo(left * (1 - unwind), 12);
    expect(guest.followLag.segments).toHaveLength(model.segments.length);
    // Left alone, it comes back to where a fall by the beta for a rise would have put it.
    for (let i = 0; i < 600; i++) followPolicyRate(engine.catalog, model, guest, 0);
    expect(guest.survey.time).toBeCloseTo(start - 0.01 * (rising[time] as number), 6);
    // A projection starts with what the game's banks have still to unwind: here, a point over where the policy rate puts every one of them.
    const lifted = structuredClone(game);
    const banks = lifted.industry as NonNullable<GameState['industry']>;
    const anchors = depositAnchors(engine.industry, banks, banks.policyRate);
    for (let i = 0; i < anchors.length; i++) banks.depositOffered[i] = (anchors[i] as number) + ((engine.industry.betaRising[i] as number) > 0 ? 0.01 : 0);
    const kinds = surveyLags(engine.markets, engine.industry, lifted.markets as NonNullable<GameState['markets']>, banks, lifted.franchise as NonNullable<GameState['franchise']>, anchors);
    expect(kinds.time?.survey).toBeCloseTo(0.01, 4);
    const copy = engine.forecastState(lifted).franchise as NonNullable<GameState['franchise']>;
    expect(copy.followLag.kinds.time?.survey).toBeCloseTo(0.01, 4);
    expect(copy.followLag.segments).toEqual(segmentLags(engine.catalog, model, kinds));
    expect(Math.max(...copy.followLag.segments)).toBeGreaterThan(0);
    // The game's own copy is left as it was.
    expect(lifted.franchise?.followLag).toEqual({ kinds: {}, segments: [] });
  });
});

it('ties the valuation and tax sub-books to separately priced cash flows in grid order', () => {
  const template = positionsOf(newBank())[0];
  if (!template) throw Error('Missing opening cash');
  fc.assert(fc.property(fc.integer({ min: 1, max: 36 }), fc.array(fc.record({
    line: fc.constantFrom(line('securities'), line('deposits.time'), line('cash')),
    floats: fc.boolean(), amount: fc.integer({ min: 1, max: 100000000 }),
    payments: fc.integer({ min: 1, max: 120 }), until: fc.integer({ min: 1, max: 60 }),
    quiet: fc.integer({ min: 0, max: 12 }), exempt: fc.boolean(),
  })), (months, terms) => {
    const positions = terms.map(t => ({ ...template, ...t }));
    const result = currentIncome(catalog, positions, rates, months);
    const single = (p: Position) => income([p], months);
    expect(result.interest).toBe(positions.reduce((sum, p) => sum + single(p), 0));
    expect(result.exempt).toBe(positions.filter(p => p.exempt).reduce((sum, p) => sum + single(p), 0));
    expect(result.deposits).toBe(of(positions, 'deposits.time').reduce((sum, p) => sum + single(p), 0));
  }));
});
