import { capitalConfig, coaConfig, cohortsConfig, creditConfig, depositProducts, funnelConfig, gameConfig, industryConfig, liquidityConfig, loanProducts, macroModelConfig, marketDynamicsConfig, marketStructureConfig, materialConfig, workoutsConfig, statesConfig, salesConfig, programsConfig, policiesConfig, newGameConfig, officesConfig, opexConfig, outlookConfig, playerDefaults, prepaymentConfig, regionalModelConfig, securitiesConfig, standinConfig, taxConfig, tiersConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  accrueHeldForSale,
  accrueLoanInterest,
  actOnLoans,
  assessLoans,
  beginLoanMonth,
  benchmarkRate,
  buildCatalog,
  capitalize,
  cellOf,
  checkBank,
  closePeriod,
  createActionResults,
  createClosings,
  createEngine,
  createLossRates,
  createPlayerBank,
  createProgramsState,
  defaultMaterialSettings,
  heldForSale,
  LATE,
  LATE_SLOTS,
  ledgerBalance,
  lifeYears,
  loanParams,
  makeForSale,
  marketRatesFromMacro,
  markHeldForSale,
  money,
  mortgagePrice,
  noteDiscount,
  ordinarySaleMarket,
  originateLoans,
  packSave,
  poolPrice,
  provideForLoans,
  readSaveHeader,
  saleMarket,
  sellFromPortfolio,
  sellHeldForSale,
  type BankConfig,
  type GameState,
  type LossRates,
  type MarketRates,
  type MaterialLoan,
  type NewGameSetup,
  type PlayerBank,
} from '../src/index';
import { fixtureAssets } from './macro-fixture';

const config: BankConfig = { coa: coaConfig, cohorts: cohortsConfig, loanProducts, depositProducts, securities: securitiesConfig, tiers: tiersConfig, credit: creditConfig, funnel: funnelConfig, prepayment: prepaymentConfig, material: materialConfig, workouts: workoutsConfig, states: statesConfig, sales: salesConfig, programs: programsConfig, policies: policiesConfig, standin: standinConfig, opex: opexConfig, tax: taxConfig, capital: capitalConfig, liquidity: liquidityConfig, player: playerDefaults, game: gameConfig, newGame: newGameConfig, macro: macroModelConfig, outlook: outlookConfig, regional: regionalModelConfig, industry: industryConfig, markets: marketStructureConfig, marketDynamics: marketDynamicsConfig, offices: officesConfig };
const catalog = buildCatalog(config);
const $ = money.fromDollars;
const P = catalog.loans.length;
const T = catalog.tiers;
const at = (id: string) => catalog.loans.findIndex((p) => p.id === id);
const sum = (values: ArrayLike<number>) => Array.from(values).reduce((a, b) => a + b, 0);
const macroRates = { fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 };
const june2026 = marketRatesFromMacro(macroRates);
const withMortgageAt = (rate: number): MarketRates => marketRatesFromMacro({ ...macroRates, mortgage30y: rate });
const params = loanParams(catalog, june2026);
const HOME = at('res_1st_fixed30');
const FIFTEEN = at('res_1st_fixed15');
const GOVERNMENT = at('res_fha_va');
const AUTO = at('auto_direct');
const OFFICE = at('cre_nonowner_office');
const TIER = 2;
const ordinary = ordinarySaleMarket(catalog);
const { mortgage, portfolio } = salesConfig;
const consumerAdds = tiersConfig.consumer.rateAdd;

const account = (bank: PlayerBank, role: keyof typeof coaConfig.roles) => ledgerBalance(catalog, bank.ledger, coaConfig.roles[role]);
/** What the open month has taken to an income or expense account so far: above zero for income. */
const earning = (bank: PlayerBank, role: keyof typeof coaConfig.roles) => 0 - account(bank, role);
const newBank = (): PlayerBank => {
  const bank = createPlayerBank(catalog, 'Test Bank');
  capitalize(catalog, bank, { commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
  return bank;
};
/** A bank that lent `amount` of one product and tier in month 0 and closed the month. */
function lent(product: number, amount: number, coupon: number, tier = TIER): { bank: PlayerBank; cell: number } {
  const bank = newBank();
  const volume = new Float64Array(P * T);
  volume[product * T + tier] = amount;
  beginLoanMonth(catalog, bank.loans, bank.ledger, 0, true, params);
  originateLoans(catalog, bank.loans, bank.ledger, 0, volume, new Float64Array(volume.length).fill(coupon), new Float64Array(volume.length));
  provideForLoans(catalog, bank.loans, bank.ledger, 0);
  accrueLoanInterest(catalog, bank.loans, bank.ledger, 0);
  closePeriod(catalog.chart, bank.ledger);
  return { bank, cell: (product * T + tier) * bank.loans.grid.buckets };
}
/** The month's loss rates in ordinary times, as the book stands. */
function ratesOf(bank: PlayerBank): LossRates {
  const rates = createLossRates(bank.loans.grid);
  assessLoans(catalog, bank.loans, null, rates);
  return rates;
}
const closeMonth = (bank: PlayerBank) => {
  closePeriod(catalog.chart, bank.ledger);
  expect(checkBank(catalog, bank)).toEqual([]);
};

describe('what the config says of sales', () => {
  it('sells fixed-rate mortgages lent as pools, each for its own margin, and leaves the weakest tier of ordinary mortgages with the bank', () => {
    expect(catalog.loans.filter((_, p) => catalog.loanSale[p]).map((p) => p.id)).toEqual(['res_1st_fixed30', 'res_1st_fixed15', 'res_fha_va']);
    expect(catalog.loanSale[HOME]).toMatchObject({ margin: 1, tiers: 4 });
    expect(catalog.loanSale[GOVERNMENT]?.tiers).toBe(T);
    expect(catalog.loanSale[at('res_jumbo')]).toBeNull();
    // A product lent one loan at a time, or at a rate that moves, cannot be made for sale.
    const refusing = (products: (typeof salesConfig)['mortgage']['products']) => () => buildCatalog({ ...config, sales: { ...salesConfig, mortgage: { ...mortgage, products } } });
    expect(refusing({ res_jumbo: { margin: 1, years: 5, tiers: 4 } })).toThrow(/res_jumbo cannot be made for sale/);
    expect(refusing({ heloc: { margin: 1, years: 5, tiers: 4 } })).toThrow(/heloc cannot be made for sale/);
    // A catalog without a product the file names leaves it out.
    const few = buildCatalog({ ...config, loanProducts: loanProducts.slice(0, 3), newGame: { ...newGameConfig, businessModels: { consumer: { ...newGameConfig.businessModels.consumer, loans: ['auto_direct'] }, commercial: { ...newGameConfig.businessModels.commercial, loans: ['ci_term'] } } } });
    expect(few.loanSale.filter(Boolean)).toHaveLength(1);
    expect(few.partnerProduct.every((product) => product === -1)).toBe(true);
  });

  it('pays a wider margin after rates have fallen and a thinner one after they have risen, within bounds, and less for everything when credit spreads are wide', () => {
    expect(ordinary).toEqual({ margin: mortgage.margin.ordinary, stress: 1 });
    expect(saleMarket(catalog, 0.01, 0).margin).toBeCloseTo(mortgage.margin.ordinary * Math.exp(mortgage.margin.perRateFall * 0.01), 12);
    expect(saleMarket(catalog, -0.005, 0).margin).toBeLessThan(mortgage.margin.ordinary);
    expect(saleMarket(catalog, 0.1, 0).margin).toBe(mortgage.margin.highest);
    expect(saleMarket(catalog, -0.1, 0).margin).toBe(mortgage.margin.lowest);
    expect(saleMarket(catalog, 0, 0.02).stress).toBeCloseTo(1 + salesConfig.market.spreadSensitivity * 0.02, 12);
    expect(saleMarket(catalog, 0, -0.01).stress).toBe(1);
    expect(saleMarket(catalog, 0, 1).stress).toBe(salesConfig.market.highestStress);
  });

  it('prices a mortgage at what is owed plus the margin, and a point of rate above or below the market at so many points of price', () => {
    const rate = june2026.mortgage30y + (consumerAdds[TIER] as number);
    expect(mortgagePrice(catalog, HOME, rate, consumerAdds[TIER] as number, june2026, ordinary)).toBeCloseTo(1 + mortgage.margin.ordinary, 12);
    // A loan priced a quarter point over the market brings more; one made before rates rose a point brings less than was lent.
    expect(mortgagePrice(catalog, HOME, rate + 0.0025, consumerAdds[TIER] as number, june2026, ordinary)).toBeCloseTo(1 + mortgage.margin.ordinary + 5 * 0.0025, 12);
    expect(mortgagePrice(catalog, HOME, rate, consumerAdds[TIER] as number, withMortgageAt(june2026.mortgage30y + 0.01), ordinary)).toBeCloseTo(1 + mortgage.margin.ordinary - 0.05, 12);
    // Each product has its own margin, and no loan sells for more or less than the bounds.
    const fifteen = loanProducts[FIFTEEN]?.rate.spread ?? 0;
    expect(mortgagePrice(catalog, FIFTEEN, june2026.mortgage30y + fifteen, 0, june2026, ordinary)).toBeCloseTo(1 + mortgage.margin.ordinary * 0.75, 12);
    expect(mortgagePrice(catalog, HOME, rate, consumerAdds[TIER] as number, withMortgageAt(0.2), ordinary)).toBe(mortgage.price.lowest);
    expect(mortgagePrice(catalog, HOME, rate + 0.1, consumerAdds[TIER] as number, june2026, ordinary)).toBe(mortgage.price.highest);
    expect(() => mortgagePrice(catalog, AUTO, 0.07, 0, june2026, ordinary)).toThrow(/not made for sale/);
  });
});

describe('mortgages made for sale', () => {
  const rate = (tier: number) => june2026.mortgage30y + (consumerAdds[tier] as number);
  /** A month's closings of 30-year mortgages: $1 million in each tier at the market's rate, and $1 million of auto loans. */
  const closings = () => {
    const closing = createClosings(catalog);
    for (let t = 0; t < T; t++) {
      closing.volume[HOME * T + t] = $(1_000_000);
      closing.coupon[HOME * T + t] = rate(t);
    }
    closing.volume[AUTO * T + TIER] = $(1_000_000);
    closing.coupon[AUTO * T + TIER] = 0.07;
    return closing;
  };
  const shares = (share: number) => catalog.loans.map((_, p) => (p === HOME || p === AUTO ? share : 0));

  it('holds the share chosen of the tiers buyers take, at what was lent less the fee, and books the rest as loans', () => {
    const bank = newBank();
    const cash = account(bank, 'cash');
    const closing = closings();
    beginLoanMonth(catalog, bank.loans, bank.ledger, 0, true, params);
    makeForSale(catalog, bank.loans.sales, bank.ledger, 0, closing, shares(0.5));
    const { sales } = bank.loans;
    // Half of the four strongest tiers; the weakest tier and the auto loans are not for sale.
    expect(sales.par[HOME]).toBe($(2_000_000));
    expect(Array.from(closing.volume.subarray(HOME * T, HOME * T + T))).toEqual([$(500_000), $(500_000), $(500_000), $(500_000), $(1_000_000)]);
    expect(closing.volume[AUTO * T + TIER]).toBe($(1_000_000));
    const fee = Math.round($(2_000_000) * (loanProducts[HOME]?.fees.upfront ?? 0));
    expect(fee).toBeGreaterThan(0);
    expect(sales.cost[HOME]).toBe($(2_000_000) - fee);
    expect(sales.month.made[HOME]).toBe($(2_000_000));
    expect(sales.coupon[HOME]).toBeCloseTo((rate(0) + rate(1) + rate(2) + rate(3)) / 4, 12);
    expect(sales.tierAdd[HOME]).toBeCloseTo(((consumerAdds[0] as number) + (consumerAdds[1] as number) + (consumerAdds[2] as number) + (consumerAdds[3] as number)) / 4, 12);
    expect(account(bank, 'loansHeldForSale')).toBe($(2_000_000) - fee);
    expect(cash - account(bank, 'cash')).toBe($(2_000_000) - fee);
    expect(heldForSale(sales)).toBe($(2_000_000) - fee);
    originateLoans(catalog, bank.loans, bank.ledger, 0, closing.volume, closing.coupon, closing.spread);
    // Half a month's interest, to be collected at the sale.
    accrueHeldForSale(catalog, sales, bank.ledger, 0);
    expect(sales.accrued[HOME]).toBe(Math.round(($(2_000_000) * (sales.coupon[HOME] as number)) / 24));
    markHeldForSale(catalog, sales, bank.ledger, 0, june2026, ordinary);
    expect(sales.writtenDown[HOME]).toBe(0);
    provideForLoans(catalog, bank.loans, bank.ledger, 0);
    accrueLoanInterest(catalog, bank.loans, bank.ledger, 0);
    closeMonth(bank);

    // The month after, they are sold: the margin and the fee are the gain, the interest comes in, and the commission is paid.
    beginLoanMonth(catalog, bank.loans, bank.ledger, 1, false, params);
    const before = account(bank, 'cash');
    const interest = sales.accrued[HOME] as number;
    sellHeldForSale(catalog, sales, bank.ledger, 1, june2026, ordinary);
    const proceeds = Math.round($(2_000_000) * (1 + mortgage.margin.ordinary));
    const commission = Math.round($(2_000_000) * mortgage.commission);
    expect(account(bank, 'cash') - before).toBe(proceeds + interest - commission);
    expect(sales.month.sold[HOME]).toBe($(2_000_000));
    expect(sales.month.gain[HOME]).toBe(proceeds - ($(2_000_000) - fee));
    expect(earning(bank, 'loanSaleGains')).toBe(proceeds - ($(2_000_000) - fee));
    expect(sales.month.commission[HOME]).toBe(commission);
    expect(heldForSale(sales)).toBe(0);
    expect(account(bank, 'loansHeldForSale')).toBe(0);
    expect([sales.par[HOME], sales.cost[HOME], sales.accrued[HOME], sales.coupon[HOME]]).toEqual([0, 0, 0, 0]);
    provideForLoans(catalog, bank.loans, bank.ledger, 1);
    accrueLoanInterest(catalog, bank.loans, bank.ledger, 1);
    closeMonth(bank);
  });

  it('carries what it holds at no more than it would bring: written down when rates rise, back up no further than cost, and sold for what the month pays', () => {
    const bank = newBank();
    const { sales } = bank.loans;
    const closing = closings();
    beginLoanMonth(catalog, bank.loans, bank.ledger, 0, true, params);
    makeForSale(catalog, sales, bank.ledger, 0, closing, shares(1));
    const cost = sales.cost[HOME] as number;
    // Rates a point higher at the month end: the loans would bring four points less than was lent.
    const higher = withMortgageAt(june2026.mortgage30y + 0.01);
    markHeldForSale(catalog, sales, bank.ledger, 0, higher, ordinary);
    const fair = Math.round($(4_000_000) * (1 + mortgage.margin.ordinary - 0.05));
    expect(sales.writtenDown[HOME]).toBe(cost - fair);
    expect(sales.month.marked[HOME]).toBe(cost - fair);
    expect(earning(bank, 'loanSaleGains')).toBe(fair - cost);
    expect(account(bank, 'loansHeldForSale')).toBe(fair);
    // Rates back where they were: written up to cost and no further.
    markHeldForSale(catalog, sales, bank.ledger, 0, june2026, ordinary);
    expect(sales.writtenDown[HOME]).toBe(0);
    expect(earning(bank, 'loanSaleGains')).toBe(0);
    expect(account(bank, 'loansHeldForSale')).toBe(cost);
    markHeldForSale(catalog, sales, bank.ledger, 0, higher, ordinary);
    closeMonth(bank);
    // Sold at the higher rates: the sale brings what the loans were written down to, and nothing more is lost.
    beginLoanMonth(catalog, bank.loans, bank.ledger, 1, false, params);
    sellHeldForSale(catalog, sales, bank.ledger, 1, higher, ordinary);
    expect(sales.month.gain[HOME]).toBe(0);
    expect(earning(bank, 'loanSaleGains')).toBe(0);
    expect(account(bank, 'loansHeldForSale')).toBe(0);
    closeMonth(bank);
  });
});

describe('sales from the portfolio', () => {
  const marketAuto = benchmarkRate(june2026, 'ust3y');
  const autoRate = marketAuto + (loanProducts[AUTO]?.rate.spread ?? 0) + (consumerAdds[TIER] as number);

  it('prices a pool at the market’s yield for its loans, less the discount for liquidity and for losses beyond the ordinary', () => {
    const { bank, cell } = lent(AUTO, $(10_000_000), autoRate);
    const loss = ratesOf(bank);
    const life = lifeYears(catalog, AUTO, 0, bank.loans.grid.remTerm[cell] as number);
    expect(life).toBeGreaterThan(1);
    expect(life).toBeLessThan(5);
    // At the market's rate in ordinary times: what is owed, less the discount (a new car loan loses a shade more than one of its age ordinarily does).
    const atMarket = poolPrice(catalog, bank.loans.grid, cell, loss, june2026, ordinary);
    expect(atMarket).toBeCloseTo(1 - portfolio.liquidityDiscount.consumer, 3);
    // A rate a point under the market's costs a point for each year the loans last.
    bank.loans.grid.coupon[cell] = autoRate - 0.01;
    expect(poolPrice(catalog, bank.loans.grid, cell, loss, june2026, ordinary)).toBeCloseTo(atMarket - 0.01 * life, 6);
    bank.loans.grid.coupon[cell] = autoRate;
    // Wide credit spreads double the discount; losses expected beyond the ordinary are taken off with a buyer's caution.
    const stressed = saleMarket(catalog, 0, 1 / salesConfig.market.spreadSensitivity);
    expect(stressed.stress).toBeCloseTo(2, 12);
    expect(poolPrice(catalog, bank.loans.grid, cell, loss, june2026, stressed)).toBeCloseTo(atMarket - portfolio.liquidityDiscount.consumer, 9);
    const worse = { ...loss, month: Float64Array.from(loss.month, (rate) => rate + 0.01 / 12) };
    expect(poolPrice(catalog, bank.loans.grid, cell, worse, june2026, ordinary)).toBeCloseTo(atMarket - portfolio.lossCaution * 0.01 * life, 9);
    // A balloon's loans are reckoned to last no longer than to the day it is due.
    expect(lifeYears(catalog, OFFICE, 36, 200)).toBeCloseTo(1, 12);
    expect(lifeYears(catalog, OFFICE, 0, 300)).toBeLessThanOrEqual(10);
  });

  it('sells a share of a product’s paying loans, takes the difference from what was owed as a gain or a loss, and lets the allowance go', () => {
    const { bank, cell } = lent(AUTO, $(10_000_000), autoRate);
    beginLoanMonth(catalog, bank.loans, bank.ledger, 1, false, params);
    const loss = ratesOf(bank);
    const allowance = bank.loans.allowance[AUTO] as number;
    const cash = account(bank, 'cash');
    const price = poolPrice(catalog, bank.loans.grid, cell, loss, june2026, ordinary);
    sellFromPortfolio(catalog, bank.loans, bank.ledger, 1, [{ product: AUTO, share: 0.4, kind: 'paying' }], loss, june2026, ordinary);
    expect(bank.loans.grid.balance[cell]).toBe($(6_000_000));
    expect(bank.loans.sales.month.poolSold[AUTO]).toBe($(4_000_000));
    expect(bank.loans.sales.month.poolProceeds[AUTO]).toBe(Math.round($(4_000_000) * price));
    expect(account(bank, 'cash') - cash).toBe(Math.round($(4_000_000) * price));
    expect(earning(bank, 'loanSaleGains')).toBe(Math.round($(4_000_000) * price) - $(4_000_000));
    // The month's provision brings the allowance to what the loans left need: two fifths of it is released.
    provideForLoans(catalog, bank.loans, bank.ledger, 1, loss);
    expect((bank.loans.allowance[AUTO] as number) / allowance).toBeCloseTo(0.6, 2);
    accrueLoanInterest(catalog, bank.loans, bank.ledger, 1);
    closeMonth(bank);
    // A product with nothing to sell, and a share of nothing, sell nothing.
    beginLoanMonth(catalog, bank.loans, bank.ledger, 2, false, params);
    sellFromPortfolio(catalog, bank.loans, bank.ledger, 2, [{ product: HOME, share: 1, kind: 'paying' }, { product: AUTO, share: 0, kind: 'paying' }], ratesOf(bank), june2026, ordinary);
    expect(sum(bank.loans.sales.month.poolSold)).toBe(0);
  });

  it('leaves loans kept one by one, loans on modified terms and loans that are behind out of a pool', () => {
    const { bank, cell } = lent(OFFICE, $(10_000_000), 0.07);
    const { grid, material } = bank.loans;
    const loan: MaterialLoan = { id: 1, borrower: 'Alder Supply', industry: 0, county: -1, product: OFFICE, tier: TIER, made: 0, cohort: material.quarter, lent: $(3_000_000), participated: 0, balance: $(3_000_000), stage: -1, health: 0, cover: 1, rating: 2, reviewed: 0, watch: false, secured: false, modified: false, exit: false, loanToValue: 0.7, debtService: 1.3, share: 1, lead: '' };
    material.loans.push(loan);
    material.nextId = 2;
    (grid.modified as Float64Array)[cell] = $(1_000_000);
    (grid.late as Float64Array)[cell * LATE_SLOTS + LATE.days60] = $(500_000);
    beginLoanMonth(catalog, bank.loans, bank.ledger, 1, false, params);
    sellFromPortfolio(catalog, bank.loans, bank.ledger, 1, [{ product: OFFICE, share: 1, kind: 'paying' }], ratesOf(bank), june2026, ordinary);
    // Ten million owed: three kept as one loan, one modified and half a million late stay.
    expect(bank.loans.sales.month.poolSold[OFFICE]).toBe($(5_500_000));
    expect(grid.balance[cell]).toBe($(4_500_000));
    expect(loan.balance).toBe($(3_000_000));
    expect(cellOf(grid, material, loan)).toBe(cell);
  });

  it('sells loans in default for a share of what they should still bring, and charges the rest off against the allowance', () => {
    const { bank, cell } = lent(AUTO, $(10_000_000), autoRate);
    const { grid } = bank.loans;
    const late = grid.late as Float64Array;
    late[cell * LATE_SLOTS + LATE.days90] = $(200_000);
    late[cell * LATE_SLOTS + LATE.liquidation] = $(100_000);
    late[cell * LATE_SLOTS + LATE.days60] = $(50_000);
    beginLoanMonth(catalog, bank.loans, bank.ledger, 1, false, params);
    const loss = ratesOf(bank);
    const discount = noteDiscount(catalog, ordinary);
    expect(discount).toBe(portfolio.nonperforming.discount);
    const cash = account(bank, 'cash');
    const allowance = account(bank, 'allowance');
    sellFromPortfolio(catalog, bank.loans, bank.ledger, 1, [{ product: AUTO, share: 1, kind: 'defaulted' }], loss, june2026, ordinary);
    const brought = Math.round($(200_000) * (1 - (loss.loss[cell] as number)) * (1 - discount)) + Math.round($(100_000) * (1 - discount));
    expect(bank.loans.sales.month.noteSold[AUTO]).toBe($(300_000));
    expect(bank.loans.sales.month.noteProceeds[AUTO]).toBe(brought);
    expect(account(bank, 'cash') - cash).toBe(brought);
    // What was owed beyond what the buyer paid is a charge-off, not a loss on a sale; loans 60 days late are not sold.
    expect(bank.loans.chargedOff[AUTO]).toBe($(300_000) - brought);
    expect(account(bank, 'allowance') - allowance).toBe($(300_000) - brought);
    expect(earning(bank, 'loanSaleGains')).toBe(0);
    expect(grid.balance[cell]).toBe($(9_700_000));
    expect([late[cell * LATE_SLOTS + LATE.days90], late[cell * LATE_SLOTS + LATE.liquidation], late[cell * LATE_SLOTS + LATE.days60]]).toEqual([0, 0, $(50_000)]);
    expect((grid.lost as Float64Array)[cell]).toBe($(300_000) - brought);
    provideForLoans(catalog, bank.loans, bank.ledger, 1, loss);
    accrueLoanInterest(catalog, bank.loans, bank.ledger, 1);
    closeMonth(bank);
    // In wide credit markets a buyer takes more off.
    expect(noteDiscount(catalog, saleMarket(catalog, 0, 0.02))).toBeCloseTo(portfolio.nonperforming.discount * (1 + salesConfig.market.spreadSensitivity * 0.02), 12);
    expect(noteDiscount(catalog, saleMarket(catalog, 0, 1))).toBeLessThanOrEqual(0.95);
  });

  it('sells loans in foreclosure with the collateral reckoned behind them', () => {
    const { bank, cell } = lent(OFFICE, $(10_000_000), 0.07);
    const late = bank.loans.grid.late as Float64Array;
    late[cell * LATE_SLOTS + LATE.liquidation] = $(1_000_000);
    bank.loans.workouts.foreclosing[OFFICE] = $(800_000);
    beginLoanMonth(catalog, bank.loans, bank.ledger, 1, false, params);
    const loss = ratesOf(bank);
    sellFromPortfolio(catalog, bank.loans, bank.ledger, 1, [{ product: OFFICE, share: 0.5, kind: 'defaulted' }], loss, june2026, ordinary);
    // Half the loans go, for what their collateral should bring less the buyer's discount, and half the collateral with them.
    expect(bank.loans.sales.month.noteSold[OFFICE]).toBe($(500_000));
    expect(bank.loans.sales.month.noteProceeds[OFFICE]).toBe(Math.round($(500_000) * 0.8 * (1 - portfolio.nonperforming.discount)));
    expect(bank.loans.workouts.foreclosing[OFFICE]).toBe($(400_000));
    sellFromPortfolio(catalog, bank.loans, bank.ledger, 1, [{ product: OFFICE, share: 1, kind: 'defaulted' }], loss, june2026, ordinary);
    expect(bank.loans.workouts.foreclosing[OFFICE]).toBe(0);
    expect(late[cell * LATE_SLOTS + LATE.liquidation]).toBe(0);
    provideForLoans(catalog, bank.loans, bank.ledger, 1, loss);
    accrueLoanInterest(catalog, bank.loans, bank.ledger, 1);
    closeMonth(bank);
  });

  it('sells a single loan for less when credit markets are stressed', () => {
    const sold = (stress: number) => {
      const { bank } = lent(OFFICE, $(10_000_000), 0.07);
      const { material } = bank.loans;
      material.loans.push({ id: 1, borrower: 'Alder Supply', industry: 0, county: -1, product: OFFICE, tier: TIER, made: 0, cohort: material.quarter, lent: $(2_000_000), participated: 0, balance: $(2_000_000), stage: -1, health: 0, cover: 1, rating: 2, reviewed: 0, watch: false, secured: false, modified: false, exit: false, loanToValue: 0.7, debtService: 1.3, share: 1, lead: '' });
      const out = actOnLoans(catalog, bank.loans.grid, material, defaultMaterialSettings(catalog), [{ loan: 1, action: 'sell' }], 1, null, createActionResults(P), stress);
      return out.proceeds[OFFICE] as number;
    };
    const discount = materialConfig.actions.sale.discount[TIER] as number;
    expect(sold(1)).toBe(Math.round($(2_000_000) * (1 - discount)));
    expect(sold(2)).toBe(Math.round($(2_000_000) * (1 - 2 * discount)));
  });
});

describe('selling loans in a game', () => {
  const engine = createEngine(config, { checkInvariants: true, assets: fixtureAssets() });
  const setup: NewGameSetup = { seed: 'SALES-1', bankName: 'Cedar Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) };
  const played = (months: number, patch?: Parameters<typeof engine.submitDecisions>[1]) => {
    const game = engine.newGame(setup);
    // These tests sell mortgages by hand: the game's style would run the sales by a rule.
    engine.submitDecisions(game, { modes: { mortgageSales: 'manual' } });
    if (patch) expect(engine.submitDecisions(game, patch).issues).toEqual([]);
    if (months > 0) engine.advance(game, { target: { months }, stopOn: [] });
    return game;
  };
  const leaf = (role: keyof typeof coaConfig.roles) => catalog.chart.leafByCode.get(coaConfig.roles[role]) as number;
  const everPosted = (game: GameState, role: keyof typeof coaConfig.roles) => game.bank.ledger.periods.some((period) => (period.activity[leaf(role)] as number) !== 0);

  it('checks what is asked for', () => {
    const game = played(1);
    const refused = (patch: Parameters<typeof engine.submitDecisions>[1]) => engine.submitDecisions(game, patch).issues.map((issue) => `${issue.control}:${issue.code}`);
    expect(refused({ loanSales: { mortgageShare: { yachts: 1 } } })).toEqual(['loanSales.mortgageShare.yachts:unknown']);
    expect(refused({ loanSales: { mortgageShare: { auto_direct: 1 } } })).toEqual(['loanSales.mortgageShare.auto_direct:notAllowed']);
    expect(refused({ loanSales: { mortgageShare: { res_1st_fixed30: 1.5 } } })).toEqual(['loanSales.mortgageShare.res_1st_fixed30:outOfRange']);
    expect(refused({ poolSales: [{ product: 'yachts', share: 0.5, kind: 'paying' }] })).toEqual(['poolSales.0:unknown']);
    expect(refused({ poolSales: [{ product: 'auto_direct', share: 2, kind: 'paying' }] })).toEqual(['poolSales.0.share:outOfRange']);
    expect(refused({ poolSales: [{ product: 'auto_direct', share: 0.5, kind: 'performing' as 'paying' }] })).toEqual(['poolSales.0:unknown']);
    // A later sale of the same loans replaces an earlier one, and a share of nothing is no sale.
    expect(refused({ poolSales: [{ product: 'auto_direct', share: 0.5, kind: 'paying' }, { product: 'auto_direct', share: 0.25, kind: 'paying' }, { product: 'auto_direct', share: 0, kind: 'defaulted' }] })).toEqual([]);
    expect(game.settings.poolSales).toEqual([{ product: AUTO, share: 0.25, kind: 'paying' }]);
  });

  it('makes its mortgages to be sold: held at a month end, sold the month after, with every invariant holding', () => {
    const kept = played(36);
    const game = played(36, { loanSales: { mortgageShare: { res_1st_fixed30: 1 } } });
    const view = engine.loanSales(game);
    const homes = view.mortgages.find((entry) => entry.id === 'res_1st_fixed30');
    expect(homes).toMatchObject({ share: 1, tiers: 4, offered: true });
    expect(homes?.month.made).toBeGreaterThan(10_000);
    expect(homes?.month.sold).toBeGreaterThan(10_000);
    expect(homes?.owed).toBeCloseTo((homes?.month.made as number), 2);
    expect(homes?.price).toBeGreaterThan(1);
    // What the screen shows is what the books carry.
    expect(view.totals.heldForSale).toBeCloseTo(heldForSale(game.bank.loans.sales) / 100, 2);
    expect(view.totals.heldForSale).toBeCloseTo(ledgerBalance(catalog, game.bank.ledger, coaConfig.roles.loansHeldForSale) / 100, 2);
    expect(view.totals.heldForSale).toBeGreaterThan(0);
    // Only the weakest tier's loans went on the books: far fewer mortgages than a bank that keeps them all.
    const owed = (state: GameState) => ledgerBalance(catalog, state.bank.ledger, loanProducts[HOME]?.ledger.balance ?? '');
    expect(owed(game)).toBeLessThan(owed(kept) * 0.25);
    expect(owed(game)).toBeGreaterThan(0);
    expect(everPosted(game, 'loanSaleGains')).toBe(true);
    expect(everPosted(kept, 'loanSaleGains')).toBe(false);
    // The share is in the month's change list the month after it is set.
    const later = played(2);
    expect(engine.submitDecisions(later, { loanSales: { mortgageShare: { res_1st_fixed30: 0.5 } } }).ok).toBe(true);
    const turn = engine.advanceMonth(later);
    expect(turn.changes.filter((change) => change.control.startsWith('loanSales.')).map((change) => [change.control, change.from, change.to, change.unit])).toEqual([['loanSales.mortgageShare.res_1st_fixed30', 0, 0.5, 'share']]);
    // The same seed plays the same game.
    expect(engine.hash(played(36, { loanSales: { mortgageShare: { res_1st_fixed30: 1 } } }))).toBe(engine.hash(game));
  });

  it('sells a pool when asked, once, and says so in the month’s changes', () => {
    const game = played(24);
    const before = engine.loanSales(game);
    const autos = before.pools.find((pool) => pool.id === 'auto_direct');
    expect(autos?.sellable).toBeGreaterThan(100_000);
    expect(autos?.price).toBeGreaterThan(0.9);
    expect(autos?.price).toBeLessThan(1.05);
    expect(engine.submitDecisions(game, { poolSales: [{ product: 'auto_direct', share: 0.5, kind: 'paying' }] }).ok).toBe(true);
    expect(engine.loanSales(game).pools.find((pool) => pool.id === 'auto_direct')?.queued).toBe(0.5);
    const turn = engine.advanceMonth(game);
    const sold = turn.changes.find((change) => change.control === 'sale.paying.auto_direct');
    expect(sold).toMatchObject({ kind: 'action', unit: 'cents' });
    const after = engine.loanSales(game);
    expect(after.totals.poolSold).toBeCloseTo((sold?.to as number) / 100, 2);
    // About half of what could be sold went (the month's own payments came first), and the queue is empty again.
    expect(after.totals.poolSold / (autos?.sellable as number)).toBeGreaterThan(0.4);
    expect(after.totals.poolSold / (autos?.sellable as number)).toBeLessThan(0.5);
    expect(game.settings.poolSales).toEqual([]);
    engine.advanceMonth(game);
    expect(engine.loanSales(game).totals.poolSold).toBe(0);
  });

  it('forecasts with the sales as they are set, leaves the game as it is, and saves them with it', () => {
    const game = played(24, { loanSales: { mortgageShare: { res_1st_fixed30: 1 } } });
    const hash = engine.hash(game);
    const forecast = engine.forecast(game, { months: 12 });
    expect(engine.hash(game)).toBe(hash);
    const copy = engine.load(engine.save(game));
    expect(copy.bank.loans.sales).toEqual(game.bank.loans.sales);
    expect(engine.hash(copy)).toBe(hash);
    // Keeping the loans instead leaves more loans on the books a year on.
    expect(engine.submitDecisions(copy, { loanSales: { mortgageShare: { res_1st_fixed30: 0 } } }).ok).toBe(true);
    const keeping = engine.forecast(copy, { months: 12 });
    expect(keeping.months.at(-1)?.loans as number).toBeGreaterThan(forecast.months.at(-1)?.loans as number);
    engine.advanceMonth(copy);
    expect(heldForSale(copy.bank.loans.sales)).toBe(0);
  });

  it('opens a version 23 save, which sold no loans and knew no partners', () => {
    const state = played(24);
    const { stateHash: _hash, ...rest } = readSaveHeader(engine.save(state));
    const { sales: _a, ...loans } = state.bank.loans;
    const { loanSales: _b, poolSales: _c, applications: _d, partners: _e, partnerActions: _f, participationOrders: _g, ...settings } = state.settings;
    const { loanSales: _h, poolSales: _i, applications: _j, partners: _k, partnerActions: _l, participationOrders: _m, ...decisions } = state.decisions as NonNullable<GameState['decisions']>;
    const { programs: _n, ...game } = state;
    void [_hash, _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n];
    const material = { ...loans.material, loans: loans.material.loans.map(({ share: _share, lead: _lead, ...loan }) => loan) };
    const old = engine.load(packSave({ ...rest, saveVersion: 23 }, { ...game, bank: { ...state.bank, loans: { ...loans, material } }, settings, decisions } as unknown as GameState));
    expect(Object.keys(old)).toEqual(Object.keys(state));
    expect(Object.keys(old.bank.loans)).toEqual(Object.keys(state.bank.loans));
    expect(Object.keys(old.settings)).toEqual(Object.keys(state.settings));
    expect(Object.keys(old.decisions ?? {})).toEqual(Object.keys(state.decisions ?? {}));
    // It opens as the game it was, with nothing sold, nothing applied for, no partner and nothing on offer, and each loan it keeps one by one its own.
    expect(old.programs).toEqual(createProgramsState(catalog));
    expect(old.bank.loans.sales).toEqual(state.bank.loans.sales);
    expect(old.settings.loanSales.mortgageShare).toEqual(catalog.loans.map(() => 0));
    expect(old.bank.loans.material.loans).toEqual(state.bank.loans.material.loans);
    expect(old.bank.loans.material.loans.every((loan) => loan.lead === '' && loan.share > 0 && loan.share <= 1)).toBe(true);
    // The bank's own months go on as they would have: what it is offered from here does not touch its books.
    engine.advance(old, { target: { months: 6 }, stopOn: [] });
    engine.advance(state, { target: { months: 6 }, stopOn: [] });
    expect(old.summaries).toEqual(state.summaries);
    expect(engine.hash({ ...old, programs: state.programs })).toBe(engine.hash(state));
  });
});
