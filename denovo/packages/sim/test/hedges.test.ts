import { bankConfig, HEDGE_INSTRUMENTS, HEDGED_ITEMS, hedgesConfig, salesConfig, type HedgeInstrument } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  accrueLoanInterest,
  annuity,
  beginLoanMonth,
  buildCatalog,
  capitalize,
  checkBank,
  closeHedge,
  closePeriod,
  closeValue,
  createClosings,
  createEngine,
  createPlayerBank,
  dealerSpread,
  economicValue,
  gapReport,
  hedgeCollateralRequired,
  hedgeCurve,
  hedgedItems,
  hedgeOci,
  hedgeSettlement,
  hedgeTotals,
  hedgeWorth,
  hedgesWorth,
  houseDepositAssumptions,
  incomeWork,
  leafOf,
  ledgerBalance,
  lineIsHedge,
  loanParams,
  makeForSale,
  markHedges,
  markHeldForSale,
  undesignateHedges,
  marketRatesFromMacro,
  money,
  mortgagePrice,
  netAssets,
  openHedge,
  optionOnRate,
  ordinarySaleMarket,
  periodRecord,
  provideForLoans,
  quoteHedge,
  RATE_LINES,
  ratePositions,
  sellHeldForSale,
  settleCollateral,
  settleHedges,
  shockedRates,
  staticIncome,
  swapRate,
  totalAssets,
  type GameState,
  type MarketRates,
  type NewGameSetup,
  type PlayerBank,
} from '../src/index';
import { fixtureAssets } from './macro-fixture';

const catalog = buildCatalog(bankConfig);
const config = hedgesConfig;
const $ = money.fromDollars;
const rates: MarketRates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
/** Every rate moved by so much. */
const moved = (shift: number): MarketRates => shockedRates(catalog, rates, { id: 'moved', label: 'Moved', kind: 'parallel', shift });
const up = moved(0.01);
const down = moved(-0.01);
const N = $(10_000_000);
const house = houseDepositAssumptions(catalog);
const line = (id: (typeof RATE_LINES)[number]) => RATE_LINES.indexOf(id);

function newBank(): PlayerBank {
  const bank = createPlayerBank(catalog, 'Test Bank');
  capitalize(catalog, bank, { commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
  return bank;
}
const balance = (bank: PlayerBank, role: keyof typeof catalog.roles) => bank.ledger.balances[leafOf(catalog.chart, catalog.roles[role])] as number;
/** What an income or expense account, or other comprehensive income, came to in a closed month: income above zero. */
const earned = (bank: PlayerBank, period: number, role: keyof typeof catalog.roles) => 0 - (periodRecord(bank.ledger, period).activity[leafOf(catalog.chart, catalog.roles[role])] as number);
const equity = (bank: PlayerBank) => netAssets(catalog, bank.ledger.balances);
const assets = (bank: PlayerBank) => totalAssets(catalog, bank.ledger.balances);
/** A month of hedging and nothing else: what is held settles, `orders` are filled, everything is marked, and the month is closed. */
function month(bank: PlayerBank, period: number, at: MarketRates, orders?: () => void): void {
  settleHedges(catalog, bank, period, at);
  orders?.();
  markHedges(catalog, bank, period, at);
  settleCollateral(catalog, bank, period, at);
  closePeriod(catalog.chart, bank.ledger);
  expect(checkBank(catalog, bank)).toEqual([]);
}
/** Strikes a hedge with all the room it could want. */
const strike = (bank: PlayerBank, period: number, instrument: HedgeInstrument, termMonths: number, at: MarketRates = rates, strikeAt?: number, notional = N) => openHedge(catalog, bank, period, at, { instrument, notional, termMonths, ...(strikeAt !== undefined ? { strike: strikeAt } : {}) }, Number.MAX_SAFE_INTEGER);
const positionsOf = (bank: PlayerBank, at: MarketRates = rates) => ratePositions(catalog, bank, at, 1, house, 36);
const income = (bank: PlayerBank, shift: number | null, months = 12) => {
  const positions = positionsOf(bank);
  return staticIncome(catalog, positions, incomeWork(positions, months), rates, months, shift === null ? null : { id: 'moved', label: 'Moved', kind: 'parallel', shift });
};

describe('what a hedge is worth (09 §6)', () => {
  it('reads the months to come off the Treasury curve, from the index as it stands', () => {
    const curve = hedgeCurve(catalog, rates, 120);
    expect(curve.forward[1]).toBe(rates.sofr);
    expect(curve.discount[0]).toBe(1);
    for (let t = 1; t <= 120; t++) {
      expect(curve.discount[t]).toBeLessThan(curve.discount[t - 1] as number);
      expect(curve.forward[t]).toBeGreaterThan(0.03);
      expect(curve.forward[t]).toBeLessThan(0.06);
    }
    // A curve that slopes up expects higher rates: a longer swap is struck higher.
    const struck = [12, 24, 60, 120].map((months) => swapRate(catalog, rates, months));
    for (let i = 1; i < struck.length; i++) expect(struck[i]).toBeGreaterThan(struck[i - 1] as number);
    // No rate is expected below the lowest rates go.
    const low = hedgeCurve(catalog, moved(-0.1), 60);
    for (let t = 1; t <= 60; t++) expect(low.forward[t]).toBe(0);
    expect(annuity(curve, 12)).toBeGreaterThan(0.95);
    expect(annuity(curve, 12)).toBeLessThan(1);
  });

  it('makes a swap struck at the swap rate worth nothing, and one side’s gain the other’s loss', () => {
    for (const months of [12, 36, 120]) {
      const par = swapRate(catalog, rates, months);
      expect(Math.abs(hedgeWorth(catalog, rates, 'payFixedSwap', N, par, months))).toBeLessThan(1e-3);
      for (const at of [up, down]) expect(hedgeWorth(catalog, at, 'payFixedSwap', N, par, months) + hedgeWorth(catalog, at, 'receiveFixedSwap', N, par, months)).toBeCloseTo(0, 6);
      // Paying a fixed rate gains when rates rise, by about a point a year on the notional for each point.
      const gain = hedgeWorth(catalog, up, 'payFixedSwap', N, par, months);
      expect(gain).toBeGreaterThan(0.9 * 0.01 * N * annuity(hedgeCurve(catalog, up, months), months));
      expect(gain).toBeLessThan(1.1 * 0.01 * N * (months / 12));
      expect(hedgeWorth(catalog, down, 'payFixedSwap', N, par, months)).toBeLessThan(0);
    }
    // A hedge with nothing left to settle is worth nothing.
    expect(hedgeWorth(catalog, up, 'payFixedSwap', N, 0.01, 0)).toBe(0);
  });

  it('prices an option on a rate that moves evenly either way', () => {
    // With no time for the rate to move, what it is over the strike; far in the money, the same; at the money, 0.3989 of how far the rate moves.
    expect(optionOnRate(0.05, 0.04, 0, true)).toBeCloseTo(0.01, 15);
    expect(optionOnRate(0.05, 0.04, 0, false)).toBe(0);
    expect(optionOnRate(0.09, 0.04, 0.005, true)).toBeCloseTo(0.05, 9);
    expect(optionOnRate(0.04, 0.04, 0.01, true)).toBeCloseTo(0.003989422804, 9);
    expect(optionOnRate(0.04, 0.04, 0.01, false)).toBeCloseTo(0.003989422804, 9);
    // A cap is worth more the lower it is struck and the longer it runs; a floor the higher it is struck.
    const cap = (struck: number, months: number) => hedgeWorth(catalog, rates, 'cap', N, struck, months);
    const floor = (struck: number, months: number) => hedgeWorth(catalog, rates, 'floor', N, struck, months);
    expect(cap(0.03, 36)).toBeGreaterThan(cap(0.04, 36));
    expect(cap(0.04, 36)).toBeGreaterThan(cap(0.05, 36));
    expect(cap(0.04, 60)).toBeGreaterThan(cap(0.04, 36));
    expect(floor(0.05, 36)).toBeGreaterThan(floor(0.04, 36));
    expect(cap(0.04, 36, )).toBeGreaterThan(0);
    // A rise in rates is what a cap is for, and a fall what a floor is for.
    expect(hedgeWorth(catalog, up, 'cap', N, 0.04, 36)).toBeGreaterThan(cap(0.04, 36));
    expect(hedgeWorth(catalog, down, 'floor', N, 0.04, 36)).toBeGreaterThan(floor(0.04, 36));
  });

  it('makes a cap less a floor at one strike the swap that pays that rate', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 0.12, noNaN: true }), fc.integer({ min: 1, max: 120 }), fc.double({ min: -0.03, max: 0.04, noNaN: true }), (struck, months, shift) => {
        const at = moved(shift);
        const swap = hedgeWorth(catalog, at, 'payFixedSwap', N, struck, months);
        const options = hedgeWorth(catalog, at, 'cap', N, struck, months) - hedgeWorth(catalog, at, 'floor', N, struck, months);
        // To a ten-millionth of the notional for each year: the share of a normal distribution is good to seven places.
        expect(Math.abs(options - swap)).toBeLessThan(N * (months / 12) * 1e-7 + 1);
      }),
    );
    // The edges: a strike of nothing, a month, and rates at nothing.
    for (const [struck, months, shift] of [[0, 1, 0], [0, 120, -0.1], [0.12, 1, 0.04], [0.0363, 12, 0]] as const) {
      const at = moved(shift);
      expect(hedgeWorth(catalog, at, 'cap', N, struck, months) - hedgeWorth(catalog, at, 'floor', N, struck, months)).toBeCloseTo(hedgeWorth(catalog, at, 'payFixedSwap', N, struck, months), 0);
    }
  });

  it('quotes a swap with the dealer’s spread against the bank, and an option with it in the premium', () => {
    const small = $(200_000_000);
    expect(config.dealerSpread.map((row) => row.spread)).toEqual([0.0005, 0.0003, 0.0002]);
    expect(dealerSpread(catalog, small)).toBe(0.0005);
    expect(dealerSpread(catalog, $(1_000_000_000))).toBe(0.0003);
    expect(dealerSpread(catalog, $(50_000_000_000))).toBe(0.0002);
    const par = swapRate(catalog, rates, 60);
    const pay = quoteHedge(catalog, rates, small, 'payFixedSwap', N, 60);
    const receive = quoteHedge(catalog, rates, small, 'receiveFixedSwap', N, 60);
    expect(pay).toMatchObject({ rate: par + 0.0005, premium: 0, swapRate: par });
    expect(receive.rate).toBe(par - 0.0005);
    expect(pay.dealerCost).toBe(Math.round(N * 0.0005 * annuity(hedgeCurve(catalog, rates, 60), 60)));
    // An option is struck at the swap rate unless the bank names a strike, and costs what it is worth and the dealer's spread over its life.
    const cap = quoteHedge(catalog, rates, small, 'cap', N, 60);
    expect(cap.rate).toBe(par);
    expect(cap.premium).toBe(Math.round(hedgeWorth(catalog, rates, 'cap', N, par, 60)) + cap.dealerCost);
    // At the swap rate a cap and a floor cost the same.
    expect(quoteHedge(catalog, rates, small, 'floor', N, 60).premium).toBe(cap.premium);
    expect(quoteHedge(catalog, rates, small, 'cap', N, 60, 0.06).premium).toBeLessThan(cap.premium);
    expect(quoteHedge(catalog, rates, small, 'cap', N, 60, 0.9).rate).toBe(config.strike.highest);
    // A larger bank pays its dealer less.
    expect(quoteHedge(catalog, rates, $(20_000_000_000), 'payFixedSwap', N, 60).rate).toBeCloseTo(par + 0.0002, 15);
  });

  it('settles a month at the index: a swap either way, an option only when it is in the money', () => {
    const hedge = (instrument: HedgeInstrument, rate: number) => ({ instrument, notional: N, rate });
    expect(hedgeSettlement(hedge('payFixedSwap', 0.04), 0.05)).toBe(Math.round($(100_000) / 12));
    expect(hedgeSettlement(hedge('payFixedSwap', 0.04), 0.03)).toBe(-Math.round($(100_000) / 12));
    expect(hedgeSettlement(hedge('receiveFixedSwap', 0.04), 0.03)).toBe(Math.round($(100_000) / 12));
    expect(hedgeSettlement(hedge('cap', 0.04), 0.05)).toBe(Math.round($(100_000) / 12));
    expect(hedgeSettlement(hedge('cap', 0.04), 0.03)).toBe(0);
    expect(hedgeSettlement(hedge('floor', 0.04), 0.03)).toBe(Math.round($(100_000) / 12));
    expect(hedgeSettlement(hedge('floor', 0.04), 0.05)).toBe(0);
  });
});

describe('a swap that pays a fixed rate: a fair-value hedge', () => {
  it('is carried at what it is worth against the loans it hedges, and touches income only by what it settles', () => {
    const bank = newBank();
    const before = equity(bank);
    month(bank, 0, rates, () => expect(strike(bank, 0, 'payFixedSwap', 60)).toBe(N));
    const [hedge] = bank.hedges.held;
    if (!hedge) throw new Error('no hedge was struck');
    const quote = quoteHedge(catalog, rates, $(28_500_000), 'payFixedSwap', N, 60);
    expect(hedge).toMatchObject({ id: 1, instrument: 'payFixedSwap', notional: N, rate: quote.rate, termMonths: 60, left: 60, opened: 0, premium: 0, premiumLeft: 0, settled: 0 });
    // Struck at the dealer's rate, it is worth less than nothing by the dealer's spread over its life.
    expect(Math.abs(hedge.value + quote.dealerCost)).toBeLessThanOrEqual(1);
    expect(balance(bank, 'hedgeLosses')).toBe(hedge.value);
    expect(balance(bank, 'hedgeGains')).toBe(0);
    expect(balance(bank, 'hedgeAdjustment')).toBe(-hedge.value);
    // Neither income nor equity has moved; the dealer holds 2% of the notional and what the swap has lost.
    expect(equity(bank)).toBe(before);
    expect(periodRecord(bank.ledger, 0)).toMatchObject({ netIncome: 0, otherComprehensiveIncome: 0 });
    expect(bank.hedges.collateral).toBe($(200_000) - hedge.value);
    expect(balance(bank, 'hedgeCollateral')).toBe(bank.hedges.collateral);
    expect(hedgeCollateralRequired(catalog, bank.hedges)).toBe(bank.hedges.collateral);

    // Rates a point higher: the swap pays the bank the difference each month, and is worth about a point a year on what is left.
    const posted = bank.hedges.collateral;
    month(bank, 1, up);
    const settled = Math.round((N * (up.sofr - hedge.rate)) / 12);
    const interest = Math.round((posted * up.fedFunds) / 12);
    expect(hedge.settled).toBe(settled);
    expect(settled).toBeGreaterThan(0);
    expect(hedge.left).toBe(59);
    expect(hedge.value).toBeGreaterThan(0.04 * N);
    expect(hedge.value).toBeLessThan(0.05 * N);
    expect(balance(bank, 'hedgeGains')).toBe(hedge.value);
    expect(balance(bank, 'hedgeLosses')).toBe(0);
    expect(balance(bank, 'hedgeAdjustment')).toBe(-hedge.value);
    expect(earned(bank, 1, 'hedgeAssetInterest')).toBe(settled);
    expect(earned(bank, 1, 'hedgeCollateralInterest')).toBe(interest);
    expect(periodRecord(bank.ledger, 1)).toMatchObject({ netIncome: settled + interest, otherComprehensiveIncome: 0 });
    expect(equity(bank)).toBe(before + settled + interest);
    expect(bank.hedges.month).toMatchObject({ assetInterest: settled, fundingInterest: 0, collateralInterest: interest });
    // With a gain, the dealer holds the initial margin alone.
    expect(bank.hedges.collateral).toBe($(200_000));
    // Rates a point lower: the bank pays, and posts what the swap has lost.
    month(bank, 2, down);
    expect(hedge.settled).toBeLessThan(0);
    expect(hedge.value).toBeLessThan(-0.04 * N);
    expect(bank.hedges.collateral).toBe($(200_000) - hedge.value);
    expect(hedgeOci(bank.hedges)).toBe(0);
  });

  it('runs to its end and leaves nothing behind', () => {
    const bank = newBank();
    month(bank, 0, rates, () => strike(bank, 0, 'payFixedSwap', 12));
    const struck = bank.hedges.held[0]?.rate ?? 0;
    let settled = 0;
    for (let period = 1; period <= 12; period++) {
      expect(bank.hedges.held).toHaveLength(1);
      month(bank, period, period % 2 === 0 ? up : down);
      settled += bank.hedges.month.assetInterest;
    }
    expect(bank.hedges.held).toEqual([]);
    expect(bank.hedges.month.ended).toBe(N);
    expect(hedgeTotals(bank.hedges)).toMatchObject({ gains: 0, losses: 0, adjustment: 0, oci: 0, swaps: 0 });
    expect(bank.hedges.collateral).toBe(0);
    for (const role of ['hedgeGains', 'hedgeLosses', 'hedgeAdjustment', 'hedgeCollateral'] as const) expect(balance(bank, role), role).toBe(0);
    // Six months with the index a point up and six with it a point down: over the year it cost what its fixed rate stood over the index.
    expect(settled).toBeCloseTo(N * (rates.sofr - struck), -1);
    expect(settled).toBeLessThan(0);
    // A month later there is nothing to settle and nothing posted.
    const entries = bank.ledger.journal.length;
    month(bank, 13, up);
    expect(bank.ledger.journal.length).toBe(entries);
  });

  it('closed early, brings what it is worth less the dealer’s spread, taken to income over the months it had left', () => {
    const bank = newBank();
    month(bank, 0, rates, () => strike(bank, 0, 'payFixedSwap', 24));
    month(bank, 1, up);
    const hedge = bank.hedges.held[0];
    if (!hedge) throw new Error('no hedge was struck');
    let proceeds = 0;
    let expected = 0;
    const cash = balance(bank, 'cash');
    month(bank, 2, up, () => {
      // It has settled the month before it is closed.
      expect(hedge.left).toBe(22);
      expected = closeValue(catalog, up, assets(bank), hedge);
      const worth = Math.round(hedgeWorth(catalog, up, 'payFixedSwap', N, hedge.rate, 22));
      expect(expected).toBe(worth - Math.round(N * 0.0005 * annuity(hedgeCurve(catalog, up, 22), 22)));
      proceeds = closeHedge(catalog, bank, 2, up, hedge.id) ?? NaN;
      expect(proceeds).toBe(expected);
      expect(closeHedge(catalog, bank, 2, up, hedge.id)).toBeNull();
    });
    expect(proceeds).toBeGreaterThan(0);
    expect(bank.hedges.held).toEqual([]);
    expect(bank.hedges.deferred).toEqual([{ instrument: 'payFixedSwap', amount: proceeds, left: 22 }]);
    expect(bank.hedges.month).toMatchObject({ closed: N, closeProceeds: proceeds });
    // The cash is in, the margin is back, and none of the gain is income yet: it stands against the loans.
    expect(balance(bank, 'cash') - cash).toBe(proceeds + bank.hedges.month.assetInterest + bank.hedges.month.collateralInterest + $(200_000));
    expect(balance(bank, 'hedgeAdjustment')).toBe(-proceeds);
    expect(periodRecord(bank.ledger, 2).netIncome).toBe(bank.hedges.month.assetInterest + bank.hedges.month.collateralInterest);
    let released = 0;
    for (let period = 3; period < 3 + 22; period++) {
      month(bank, period, rates);
      expect(earned(bank, period, 'hedgeAssetInterest')).toBe(bank.hedges.month.released);
      released += bank.hedges.month.released;
    }
    expect(released).toBe(proceeds);
    expect(bank.hedges.deferred).toEqual([]);
    expect(balance(bank, 'hedgeAdjustment')).toBe(0);
  });
});

describe('a swap that receives a fixed rate: a cash-flow hedge', () => {
  it('is marked through other comprehensive income, and its settlements are income', () => {
    const bank = newBank();
    const before = equity(bank);
    month(bank, 0, rates, () => strike(bank, 0, 'receiveFixedSwap', 36));
    const hedge = bank.hedges.held[0];
    if (!hedge) throw new Error('no hedge was struck');
    expect(hedge.rate).toBeCloseTo(swapRate(catalog, rates, 36) - 0.0005, 15);
    expect(hedge.value).toBeLessThan(0);
    expect(periodRecord(bank.ledger, 0)).toMatchObject({ netIncome: 0, otherComprehensiveIncome: hedge.value });
    expect(balance(bank, 'hedgeAdjustment')).toBe(0);
    expect(hedgeOci(bank.hedges)).toBe(hedge.value);
    const first = hedge.value;
    // Rates fall a point: the swap gains, and pays the bank each month.
    month(bank, 1, down);
    expect(hedge.value).toBeGreaterThan(0.02 * N);
    expect(hedge.settled).toBe(Math.round((N * (hedge.rate - down.sofr)) / 12));
    expect(periodRecord(bank.ledger, 1).otherComprehensiveIncome).toBe(hedge.value - first);
    expect(periodRecord(bank.ledger, 1).netIncome).toBe(hedge.settled + bank.hedges.month.collateralInterest);
    expect(equity(bank)).toBe(before + hedge.value + hedge.settled + bank.hedges.month.collateralInterest);
    expect(hedgeOci(bank.hedges)).toBe(hedge.value);
    // Closed while it has a gain: the gain stays in equity, and comes into income over the 34 months that were left.
    let proceeds = 0;
    month(bank, 2, down, () => (proceeds = closeHedge(catalog, bank, 2, down, hedge.id) ?? NaN));
    expect(bank.hedges.deferred).toEqual([{ instrument: 'receiveFixedSwap', amount: proceeds, left: 34 }]);
    expect(hedgeOci(bank.hedges)).toBe(proceeds);
    let comprehensive = 0;
    let released = 0;
    for (let period = 3; period < 3 + 34; period++) {
      month(bank, period, up);
      comprehensive += periodRecord(bank.ledger, period).otherComprehensiveIncome;
      released += earned(bank, period, 'hedgeAssetInterest');
    }
    expect(released).toBe(proceeds);
    expect(comprehensive).toBe(-proceeds);
    expect(hedgeOci(bank.hedges)).toBe(0);
    expect(bank.hedges.deferred).toEqual([]);
  });
});

describe('a cap and a floor bought', () => {
  it('pays for a cap at the start, takes its premium to the cost of funding month by month, and is paid when the index is over the strike', () => {
    const bank = newBank();
    const cash = balance(bank, 'cash');
    month(bank, 0, rates, () => expect(strike(bank, 0, 'cap', 12, rates, 0.04)).toBe(N));
    const hedge = bank.hedges.held[0];
    if (!hedge) throw new Error('no hedge was struck');
    const { premium } = hedge;
    expect(premium).toBe(quoteHedge(catalog, rates, $(28_500_000), 'cap', N, 12, 0.04).premium);
    expect(premium).toBeGreaterThan(0);
    // Paid in full, with nothing for the dealer to hold; it is carried at what it is worth, and the dealer's part of the premium is a loss in equity at once.
    expect(cash - balance(bank, 'cash')).toBe(premium);
    expect(bank.hedges.collateral).toBe(0);
    expect(hedge).toMatchObject({ rate: 0.04, premiumLeft: premium, left: 12 });
    expect(balance(bank, 'hedgeGains')).toBe(hedge.value);
    expect(periodRecord(bank.ledger, 0)).toMatchObject({ netIncome: 0, otherComprehensiveIncome: hedge.value - premium });
    expect(hedge.value - premium).toBeLessThan(0);
    let paid = 0;
    let expensed = 0;
    let comprehensive = hedge.value - premium;
    let funding = 0;
    for (let period = 1; period <= 12; period++) {
      // The index at 3.63% pays nothing against a strike of 4%; two points higher, it pays 1.63% a year.
      const at = period > 6 ? moved(0.02) : rates;
      month(bank, period, at);
      expect(bank.hedges.month.fundingInterest).toBe(period > 6 ? Math.round((N * (at.sofr - 0.04)) / 12) : 0);
      expect(bank.hedges.month.assetInterest).toBe(0);
      paid += bank.hedges.month.fundingInterest;
      expensed += bank.hedges.month.premiumExpensed;
      comprehensive += periodRecord(bank.ledger, period).otherComprehensiveIncome;
      funding += earned(bank, period, 'hedgeFundingInterest');
      if (period < 12) expect(hedgeOci(bank.hedges)).toBe(comprehensive);
    }
    expect(expensed).toBe(premium);
    expect(paid).toBe(6 * Math.round((N * (moved(0.02).sofr - 0.04)) / 12));
    // What the hedge did to the cost of funding: what it paid, less what it cost.
    expect(funding).toBe(paid - premium);
    expect(comprehensive).toBe(0);
    expect(bank.hedges.held).toEqual([]);
    expect(balance(bank, 'hedgeGains')).toBe(0);
    expect(balance(bank, 'cash')).toBe(cash - premium + paid);
  });

  it('pays a floor when the index is under the strike, into the interest its assets earn; closed early, it never costs the bank', () => {
    const bank = newBank();
    month(bank, 0, rates, () => strike(bank, 0, 'floor', 24, rates, 0.035));
    const hedge = bank.hedges.held[0];
    if (!hedge) throw new Error('no hedge was struck');
    month(bank, 1, down);
    expect(bank.hedges.month.assetInterest).toBe(Math.round((N * (0.035 - down.sofr)) / 12));
    expect(bank.hedges.month.fundingInterest).toBe(0);
    expect(earned(bank, 1, 'hedgeAssetInterest')).toBe(bank.hedges.month.assetInterest - bank.hedges.month.premiumExpensed);
    // Rates four points higher: the floor is worth next to nothing, and closing it brings nothing rather than a bill.
    const high = moved(0.04);
    let proceeds = NaN;
    month(bank, 2, high, () => (proceeds = closeHedge(catalog, bank, 2, high, hedge.id) ?? NaN));
    expect(proceeds).toBe(0);
    // What of its premium was not yet expensed still is, over the months it had left.
    expect(bank.hedges.deferred).toEqual([{ instrument: 'floor', amount: -hedge.premiumLeft, left: 22 }]);
    expect(hedgeOci(bank.hedges)).toBe(-hedge.premiumLeft);
    for (let period = 3; period < 25; period++) month(bank, period, rates);
    expect(hedgeOci(bank.hedges)).toBe(0);
    expect(bank.hedges.deferred).toEqual([]);
  });
});

describe('what a dealer will write', () => {
  it('writes no more than there is to hedge, nothing under its smallest, and no more than a bank may hold', () => {
    const bank = newBank();
    const write = (notional: number, room: number) => openHedge(catalog, bank, 0, rates, { instrument: 'payFixedSwap', notional, termMonths: 36 }, room);
    expect(write(N, $(4_000_000))).toBe($(4_000_000));
    expect(write(N, $(999_999))).toBe(0);
    expect(write(N, -5)).toBe(0);
    expect(write($(999_999), N)).toBe(0);
    expect(bank.hedges.held.map((hedge) => [hedge.id, hedge.notional])).toEqual([[1, $(4_000_000)]]);
    expect(() => write(N + 0.5, N)).toThrow(/whole number of cents/);
    expect(() => openHedge(catalog, bank, 0, rates, { instrument: 'cap', notional: N, termMonths: 120 }, N)).toThrow(/runs 12 to 84 months/);
    for (let i = 1; i < config.mostHedges; i++) expect(write($(1_000_000), N)).toBe($(1_000_000));
    expect(write($(1_000_000), N)).toBe(0);
    expect(bank.hedges.held).toHaveLength(config.mostHedges);
    markHedges(catalog, bank, 0, rates);
    settleCollateral(catalog, bank, 0, rates);
    expect(checkBank(catalog, bank)).toEqual([]);
  });

  it('says what there is to hedge: a new bank has only cash, which earns a floating rate', () => {
    const bank = newBank();
    const cash = balance(bank, 'cash');
    expect(HEDGED_ITEMS).toEqual(['fixedAssets', 'floatingAssets', 'funding']);
    expect(hedgedItems(catalog, bank, positionsOf(bank))).toEqual({ amounts: [0, cash, 0], rates: [0, rates.iorb, 0] });
    // Cash posted with a dealer is still cash at a floating rate.
    month(bank, 0, rates, () => strike(bank, 0, 'payFixedSwap', 36));
    expect(hedgedItems(catalog, bank, positionsOf(bank)).amounts).toEqual([0, cash, 0]);
  });
});

describe('hedges, as interest-rate risk sees them', () => {
  it('makes a swap two positions, and leaves options out of the gap report', () => {
    const bank = newBank();
    month(bank, 0, rates, () => {
      strike(bank, 0, 'payFixedSwap', 60);
      strike(bank, 0, 'cap', 36, rates, 0.04, $(5_000_000));
    });
    const positions = positionsOf(bank);
    const hedges = positions.filter((position) => lineIsHedge(position.line));
    const [swap, cap] = bank.hedges.held;
    expect(hedges.map((position) => [RATE_LINES[position.line], position.amount, position.floats, position.until, position.valued])).toEqual([
      ['hedges.receive', N, true, 0, false],
      ['hedges.pay', N, false, 60, false],
      ['hedges.options', $(5_000_000), true, 36, false],
    ]);
    expect(hedges[0]?.rate).toBe(rates.sofr);
    expect(hedges[1]?.rate).toBe(swap?.rate);
    // A swap that ends is taken to be written again at what one then costs.
    expect(hedges[1]?.reset).toBe(quoteHedge(catalog, rates, assets(bank), 'payFixedSwap', N, 60).rate);
    // The cap pays nothing with the index under its strike, and costs its premium a year.
    const cost = ((cap?.premium ?? 0) / $(5_000_000) / 36) * 12;
    expect(hedges[2]).toMatchObject({ rate: -cost, floor: -cost, passUp: 1, passDown: 1 });
    const report = gapReport(catalog, positions, true);
    const B = catalog.config.rateRisk.buckets.length;
    const row = (id: (typeof RATE_LINES)[number]) => Array.from(report.amounts.subarray(line(id) * B, (line(id) + 1) * B));
    // What the swap receives reprices at once; what it pays, when it ends in five years.
    expect(row('hedges.receive')).toEqual([N, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(row('hedges.pay')).toEqual([0, 0, 0, 0, 0, 0, N, 0, 0, 0]);
    expect(row('hedges.options')).toEqual(new Array(B).fill(0));
    expect(report.totals[line('hedges.options')]).toBe(0);
  });

  it('adds to a year’s net interest income, under a move in rates, what the hedge would then settle', () => {
    const plain = newBank();
    month(plain, 0, rates);
    const change = (bank: PlayerBank, shift: number) => income(bank, shift) - income(bank, null) - (income(plain, shift) - income(plain, null));
    // A bank that pays a fixed rate on $10 million earns $100,000 more a year for a point's rise, and as much less for a fall.
    const payer = newBank();
    month(payer, 0, rates, () => strike(payer, 0, 'payFixedSwap', 60));
    expect(change(payer, 0.01)).toBeCloseTo($(100_000), -1);
    expect(change(payer, -0.01)).toBeCloseTo(-$(100_000), -1);
    // With rates unmoved it costs what the fixed rate is over the index.
    expect(income(payer, null) - income(plain, null)).toBeCloseTo(N * (rates.sofr - (payer.hedges.held[0]?.rate ?? 0)), -4);
    const receiver = newBank();
    month(receiver, 0, rates, () => strike(receiver, 0, 'receiveFixedSwap', 60));
    expect(change(receiver, -0.02)).toBeCloseTo($(200_000), -1);
    // A cap struck at 4% pays 1.63% a year once rates are two points up, and nothing more than its premium is lost when they fall. (The cash its premium took earns the bank nothing either way.)
    const capped = newBank();
    month(capped, 0, rates, () => strike(capped, 0, 'cap', 36, rates, 0.04));
    const paid = capped.hedges.held[0]?.premium ?? 0;
    expect(change(capped, 0.02)).toBeCloseTo(N * (rates.sofr + 0.02 - 0.04) - paid * 0.02, -1);
    expect(change(capped, -0.02)).toBeCloseTo(paid * 0.02, -1);
    // With rates unmoved it costs a third of its premium a year, and the interest on the cash that paid for it.
    expect(income(capped, null) - income(plain, null)).toBeCloseTo(-paid / 3 - paid * rates.iorb, -1);
    const floored = newBank();
    month(floored, 0, rates, () => strike(floored, 0, 'floor', 36, rates, 0.03));
    const cost = floored.hedges.held[0]?.premium ?? 0;
    expect(change(floored, -0.02)).toBeCloseTo(N * (0.03 - (rates.sofr - 0.02)) + cost * 0.02, -1);
    expect(change(floored, 0.02)).toBeCloseTo(-cost * 0.02, -1);
    // A swap with eight months left pays its fixed rate for eight, and the rate of a new one for the rest of the year.
    const short = newBank();
    month(short, 0, rates, () => strike(short, 0, 'payFixedSwap', 12));
    for (let period = 1; period <= 4; period++) month(short, period, rates);
    expect(short.hedges.held[0]?.left).toBe(8);
    // (To the fifty dollars or so that four months of settlements have moved its cash by.)
    expect(change(short, 0.01)).toBeCloseTo($(100_000) - (4 / 12) * $(100_000), -4);
  });

  it('counts in the economic value of equity what every hedge would be worth at once after a move in rates', () => {
    const bank = newBank();
    month(bank, 0, rates, () => {
      strike(bank, 0, 'payFixedSwap', 60);
      strike(bank, 0, 'receiveFixedSwap', 24, rates, undefined, $(4_000_000));
      strike(bank, 0, 'floor', 36, rates, 0.035, $(5_000_000));
    });
    const positions = positionsOf(bank);
    const [payer, receiver, floor] = bank.hedges.held;
    const value = (shift: number | null) => economicValue(catalog, bank, positions, rates, shift === null ? null : { id: 'moved', label: 'Moved', kind: 'parallel', shift });
    // The bank holds only cash beside its hedges. Equity already carries the cash-flow hedges at what they are worth; the fair-value hedge's worth is in no equity, and is added.
    expect(value(null)).toBeCloseTo(equity(bank) + (payer?.value ?? 0), 0);
    for (const shift of [-0.03, -0.01, 0.01, 0.02]) expect(value(shift) - value(null)).toBeCloseTo(hedgesWorth(catalog, bank.hedges, moved(shift)) - hedgesWorth(catalog, bank.hedges, rates), 4);
    // Paying fixed on $10 million for five years gains far more from a rise than the smaller hedges lose.
    expect(value(0.02)).toBeGreaterThan(value(null) + $(500_000));
    expect(value(-0.02)).toBeLessThan(value(null) - $(500_000));
    expect((receiver?.value ?? 0) + (floor?.value ?? 0)).toBeLessThan(floor?.premium ?? 0);
    // What a fair-value hedge closed early brought stands against the loans, and is the bank's all the same.
    month(bank, 1, up, () => closeHedge(catalog, bank, 1, up, payer?.id ?? 0));
    const left = bank.hedges.deferred[0]?.amount ?? 0;
    expect(left).toBeGreaterThan(0);
    const after = positionsOf(bank, up);
    expect(economicValue(catalog, bank, after, up, null)).toBeCloseTo(equity(bank) + left, -1);
  });
});

describe('mortgages sold forward (07 §11, §16)', () => {
  const HOME = catalog.loans.findIndex((p) => p.id === 'res_1st_fixed30');
  const T = catalog.tiers;
  const ordinary = ordinarySaleMarket(catalog);
  const params = loanParams(catalog, rates);
  const higher: MarketRates = { ...rates, mortgage30y: rates.mortgage30y + 0.01 };
  const { cost } = config.forwardSales;
  /** A bank that made $4 million of 30-year mortgages for sale at the market's rate, `share` of them sold forward. */
  function made(share: number): PlayerBank {
    const bank = newBank();
    const closing = createClosings(catalog);
    const adds = bankConfig.tiers[catalog.loans[HOME]?.credit.tiers ?? 'consumer'].rateAdd;
    for (let t = 0; t < 4; t++) {
      closing.volume[HOME * T + t] = $(1_000_000);
      closing.coupon[HOME * T + t] = rates.mortgage30y + (adds[t] as number);
    }
    beginLoanMonth(catalog, bank.loans, bank.ledger, 0, true, params);
    makeForSale(catalog, bank.loans.sales, bank.ledger, 0, closing, catalog.loans.map((_, p) => (p === HOME ? 1 : 0)), { share, rates, market: ordinary });
    return bank;
  }
  const close = (bank: PlayerBank, period: number) => {
    provideForLoans(catalog, bank.loans, bank.ledger, period);
    accrueLoanInterest(catalog, bank.loans, bank.ledger, period);
    closePeriod(catalog.chart, bank.ledger);
    expect(checkBank(catalog, bank)).toEqual([]);
  };
  const par = $(4_000_000);
  const today = 1 + salesConfig.mortgage.margin.ordinary;

  it('delivers what was sold forward at the price of the day it was made, whatever rates have done since', () => {
    const sold = (share: number, at: MarketRates) => {
      const bank = made(share);
      const { sales } = bank.loans;
      expect(sales.forward[HOME]).toBe(Math.floor(par * share));
      expect(sales.month.forwardSold[HOME]).toBe(Math.floor(par * share));
      if (share > 0) expect(sales.forwardPrice[HOME]).toBeCloseTo(today, 12);
      // Carried at no more than it will bring: what is sold forward will bring its price whatever the month end's rates.
      markHeldForSale(catalog, sales, bank.ledger, 0, at, ordinary);
      const writtenDown = sales.month.marked[HOME] as number;
      close(bank, 0);
      const carried = (sales.cost[HOME] as number) - (sales.writtenDown[HOME] as number);
      const cash = balance(bank, 'cash');
      beginLoanMonth(catalog, bank.loans, bank.ledger, 1, false, params);
      sellHeldForSale(catalog, sales, bank.ledger, 1, at, ordinary);
      const commission = Math.round(par * salesConfig.mortgage.commission);
      expect([sales.forward[HOME], sales.forwardPrice[HOME], sales.par[HOME]]).toEqual([0, 0, 0]);
      return { brought: balance(bank, 'cash') - cash + commission, carried, gain: sales.month.gain[HOME] as number, forwardGain: sales.month.forwardGain[HOME] as number, delivered: sales.month.forwardDelivered[HOME] as number, writtenDown };
    };
    const market = mortgagePrice(catalog, HOME, rates.mortgage30y, 0, higher, ordinary);
    expect(market).toBeCloseTo(today - 0.05, 12);
    // Nothing sold forward: a point's rise in rates takes five points off the price.
    const open = sold(0, higher);
    expect(open.brought).toBe(Math.round(par * market));
    expect(open).toMatchObject({ forwardGain: 0, delivered: 0 });
    // All of it sold forward: the price of the day it was made, less an eighth of a point.
    const all = sold(1, higher);
    expect(all.brought).toBe(Math.round(par * today) - Math.round(par * cost));
    expect(all.delivered).toBe(par);
    expect(all.forwardGain).toBe(all.brought - open.brought);
    expect(all.forwardGain).toBeGreaterThan(0.04 * par);
    // Nothing was written off it while it was held, where the loans not sold forward were.
    expect(all.writtenDown).toBe(0);
    expect(open.writtenDown).toBeGreaterThan(0);
    // Half sold forward: half of each.
    const half = sold(0.5, higher);
    expect(half.brought).toBe(Math.round((par / 2) * today + (par / 2) * market) - Math.round((par / 2) * cost));
    // With rates unmoved a forward sale only costs; had they fallen, it would have given up the rise in price.
    expect(sold(1, rates).forwardGain).toBe(-Math.round(par * cost));
    const lower: MarketRates = { ...rates, mortgage30y: rates.mortgage30y - 0.005 };
    expect(sold(1, lower).forwardGain).toBeLessThan(-0.02 * par);
    expect(sold(1, lower).brought).toBe(all.brought);
  });
});

describe('hedges in a game', () => {
  const frozen = createEngine(bankConfig, { checkInvariants: true });
  const setup = (over: Partial<NewGameSetup> = {}): NewGameSetup => ({ seed: 'HEDGE-1', bankName: 'Tidewater Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(2_000_000), surplus: $(18_000_000), preOpeningCosts: $(1_000_000), ...over });
  const played = (months: number): GameState => {
    const game = frozen.newGame(setup({ rates }));
    if (months > 0) frozen.advance(game, { target: { months }, stopOn: [] });
    return game;
  };
  const refused = (game: GameState, patch: Parameters<typeof frozen.submitDecisions>[1]) => frozen.submitDecisions(game, patch).issues.map((issue) => `${issue.control}: ${issue.code}`);

  it('checks an order before it is queued', () => {
    const game = played(1);
    const open = { kind: 'open', instrument: 'payFixedSwap', notional: N, termMonths: 60 } as const;
    expect(refused(game, { hedgeOrders: [{ ...open, instrument: 'swaption' as never }] })).toEqual(['hedgeOrders.0.instrument: unknown']);
    expect(refused(game, { hedgeOrders: [{ ...open, notional: $(999_999) }] })).toEqual(['hedgeOrders.0.notional: outOfRange']);
    expect(refused(game, { hedgeOrders: [{ ...open, notional: N + 0.5 }] })).toEqual(['hedgeOrders.0.notional: notWholeNumber']);
    expect(refused(game, { hedgeOrders: [{ ...open, termMonths: 121 }] })).toEqual(['hedgeOrders.0.termMonths: outOfRange']);
    expect(refused(game, { hedgeOrders: [{ ...open, instrument: 'cap', termMonths: 96 }] })).toEqual(['hedgeOrders.0.termMonths: outOfRange']);
    // A swap is struck at the market's rate; an option's strike has its bounds.
    expect(refused(game, { hedgeOrders: [{ ...open, strike: 0.04 }] })).toEqual(['hedgeOrders.0.strike: notAllowed']);
    expect(refused(game, { hedgeOrders: [{ ...open, instrument: 'floor', strike: 0.2 }] })).toEqual(['hedgeOrders.0.strike: outOfRange']);
    expect(refused(game, { hedgeOrders: [{ kind: 'close', hedge: 7 }] })).toEqual(['hedgeOrders.0.hedge: unknown']);
    expect(refused(game, { hedgeOrders: [{ kind: 'swap' } as never, open] })).toEqual(['hedgeOrders.0: unknown']);
    expect(game.settings.hedgeOrders).toEqual([]);
    expect(refused(game, { mortgageForwardShare: 1.5 })).toEqual(['mortgageForwardShare: outOfRange']);
    expect(refused(game, { hedgeOrders: [open, { ...open, instrument: 'cap', strike: 0.045, termMonths: 36 }] })).toEqual([]);
    expect(game.settings.hedgeOrders).toEqual([open, { kind: 'open', instrument: 'cap', notional: N, termMonths: 36, strike: 0.045 }]);
    // Every instrument of the config has its terms, and a bank opens with no hedge, selling forward the share of its mortgages for sale that a department head would (Phase 5 stage 10).
    expect(Object.keys(config.instruments)).toEqual([...HEDGE_INSTRUMENTS]);
    expect(played(0).settings).toMatchObject({ hedgeOrders: [], mortgageForwardShare: bankConfig.policies.mortgageSales.house.forwardShare });
  });

  it('fills the month’s orders as far as there is something to hedge, lists them, and shows the book', () => {
    const game = played(36);
    const before = frozen.hedges(game);
    expect(before).toMatchObject({ open: true, index: { id: 'sofr', rate: rates.sofr }, dealerSpread: 0.0005, hedges: [], deferred: [], orders: [] });
    expect(before.instruments.map((entry) => [entry.id, entry.accounting, entry.item, entry.quotes.map((quote) => quote.termMonths)])).toEqual([
      ['payFixedSwap', 'fairValue', 'fixedAssets', [12, 24, 36, 60, 84, 120]],
      ['receiveFixedSwap', 'cashFlow', 'floatingAssets', [12, 24, 36, 60, 84, 120]],
      ['cap', 'cashFlow', 'funding', [12, 24, 36, 60, 84]],
      ['floor', 'cashFlow', 'floatingAssets', [12, 24, 36, 60, 84]],
    ]);
    // A swap is quoted with the dealer's spread and no premium; an option with a premium, more for a longer one.
    const quotes = (id: HedgeInstrument) => before.instruments.find((entry) => entry.id === id)?.quotes ?? [];
    for (const quote of quotes('payFixedSwap')) expect(quote).toMatchObject({ rate: swapRate(catalog, rates, quote.termMonths) + 0.0005, premiumShare: 0 });
    quotes('cap').forEach((quote, i, all) => expect(quote.premiumShare).toBeGreaterThan(all[i - 1]?.premiumShare ?? 0));
    const items = Object.fromEntries(before.items.map((item) => [item.id, item]));
    // Three years in, the bank has loans at fixed rates, some cash, and deposits that are paid a rate.
    expect(items.fixedAssets?.amount).toBeGreaterThan(30_000_000);
    expect(items.fixedAssets?.rate).toBeGreaterThan(0.04);
    expect(items.floatingAssets?.amount).toBeGreaterThan(1_000_000);
    expect(items.funding?.amount).toBeGreaterThan(5_000_000);
    for (const item of before.items) expect(item).toMatchObject({ hedged: 0, room: item.amount, beyond: false });
    const room = Math.round((items.floatingAssets?.amount ?? 0) * 100);
    expect(room).toBeLessThan($(100_000_000));
    expect(
      frozen.submitDecisions(game, {
        hedgeOrders: [
          { kind: 'open', instrument: 'payFixedSwap', notional: N, termMonths: 60 },
          { kind: 'open', instrument: 'cap', notional: $(3_000_000), termMonths: 36, strike: 0.04 },
          // More than the bank holds at a floating rate: written as far as that goes, and a floor after it not at all.
          { kind: 'open', instrument: 'receiveFixedSwap', notional: $(100_000_000), termMonths: 24 },
          { kind: 'open', instrument: 'floor', notional: $(2_000_000), termMonths: 24 },
        ],
      }).ok,
    ).toBe(true);
    expect(frozen.hedges(game).orders).toHaveLength(4);
    frozen.advanceMonth(game);
    expect(game.settings.hedgeOrders).toEqual([]);
    expect(game.changes.filter((change) => change.control.startsWith('hedges.')).map((change) => [change.control, change.to, change.area, change.mode, change.kind])).toEqual([
      ['hedges.opened.payFixedSwap', N, 'rateRisk', 'manual', 'action'],
      ['hedges.opened.cap', $(3_000_000), 'rateRisk', 'manual', 'action'],
      ['hedges.opened.receiveFixedSwap', room, 'rateRisk', 'manual', 'action'],
    ]);
    expect(game.alerts.filter((alert) => alert.kind === 'hedgeRefused')).toEqual([{ kind: 'hedgeRefused', severity: 'amber', month: 36, amount: $(100_000_000) - room + $(2_000_000) }]);
    const view = frozen.hedges(game);
    expect(view.hedges.map((hedge) => [hedge.id, hedge.instrument, hedge.notional, hedge.termMonths, hedge.monthsLeft, hedge.endsMonth])).toEqual([
      [1, 'payFixedSwap', 10_000_000, 60, 60, 96],
      [2, 'cap', 3_000_000, 36, 36, 72],
      [3, 'receiveFixedSwap', room / 100, 24, 24, 60],
    ]);
    const book = game.bank.hedges;
    const totals = hedgeTotals(book);
    expect(view.totals).toMatchObject({ notional: (N + $(3_000_000) + room) / 100, gains: totals.gains / 100, losses: totals.losses / 100, adjustment: totals.adjustment / 100, otherComprehensiveIncome: totals.oci / 100, collateral: book.collateral / 100, collateralRequired: book.collateral / 100, collateralRate: rates.fedFunds });
    expect(view.month).toMatchObject({ opened: (N + $(3_000_000) + room) / 100, premiumsPaid: (book.held[1]?.premium ?? 0) / 100, interest: 0 });
    // Closing a hedge today would cost the dealer's spread again.
    for (const hedge of view.hedges) expect(hedge.closeValue).toBeLessThan(hedge.value);
    // With the index under the fixed rate, paying fixed costs the bank over a year and receiving it earns.
    expect(view.hedges[0]?.yearAtTodaysRates).toBeLessThan(0);
    expect(view.hedges[2]?.yearAtTodaysRates).toBeGreaterThan(0);
    expect(view.hedges[1]?.yearAtTodaysRates).toBeCloseTo(-(view.hedges[1]?.premium ?? 0) / 3, 6);
    expect(frozen.hedges(game).items.find((item) => item.id === 'fixedAssets')).toMatchObject({ hedged: 10_000_000, beyond: false });
    // Interest-rate risk now counts them.
    const risk = frozen.rateRisk(game);
    expect(risk.lines.filter((entry) => entry.hedge).map((entry) => [entry.id, entry.amount])).toEqual([['hedges.receive', (N + room) / 100], ['hedges.options', 0], ['hedges.pay', (N + room) / 100]]);
    const sheet = risk.lines.filter((entry) => !entry.hedge);
    expect(sheet.filter((entry) => entry.asset).reduce((sum, entry) => sum + entry.amount, 0) + risk.notSensitive.assets).toBeCloseTo(risk.totalAssets, 2);

    // What a hedge would do can be seen before it is ordered: the measures as they would stand with it struck today, the game untouched.
    const untouched = frozen.hash(game);
    const more = frozen.rateRisk(game, { orders: [{ kind: 'open', instrument: 'payFixedSwap', notional: N, termMonths: 84 }, { kind: 'close', hedge: 3 }] });
    expect(frozen.hash(game)).toBe(untouched);
    expect(more.lines.find((entry) => entry.id === 'hedges.pay')?.amount).toBe((2 * N) / 100);
    const rise = (of: typeof risk) => of.scenarios.find((entry) => entry.id === 'up100')?.income[0]?.change ?? 0;
    // Paying fixed on another $10 million, and no longer receiving it on what was closed, earns a point more on both when rates rise a point.
    expect(rise(more) - rise(risk)).toBeCloseTo((N + room) / 100 / 100, 0);
    const worth = (of: typeof risk) => of.scenarios.find((entry) => entry.id === 'up200')?.value?.change ?? 0;
    expect(worth(more)).toBeGreaterThan(worth(risk) + 1_000_000);
    expect(frozen.rateRisk(game, { orders: [] })).toEqual(risk);
    expect(() => frozen.rateRisk(game, { orders: [{ kind: 'open', instrument: 'cap', notional: N, termMonths: 500 }] })).toThrow(/no hedge orders \(hedgeOrders.0.termMonths: outOfRange\)/);

    // The month after, each settles; a hedge is closed by its number, and the book is kept in a save.
    expect(frozen.submitDecisions(game, { hedgeOrders: [{ kind: 'close', hedge: 3 }, { kind: 'close', hedge: 3 }] }).ok).toBe(true);
    expect(game.settings.hedgeOrders).toEqual([{ kind: 'close', hedge: 3 }]);
    frozen.advanceMonth(game);
    expect(game.changes.filter((change) => change.control.startsWith('hedges.')).map((change) => [change.control, change.to])).toEqual([['hedges.closed.receiveFixedSwap', room]]);
    expect(book.held.map((hedge) => [hedge.id, hedge.left])).toEqual([[1, 59], [2, 35]]);
    expect(book.deferred).toHaveLength(1);
    expect(book.month.assetInterest + book.month.fundingInterest).not.toBe(0);
    expect(refused(game, { hedgeOrders: [{ kind: 'close', hedge: 3 }] })).toEqual(['hedgeOrders.0.hedge: unknown']);
    const reopened = frozen.load(frozen.save(game));
    expect(frozen.hash(reopened)).toBe(frozen.hash(game));
    expect(reopened.bank.hedges).toEqual(book);
    // A forecast settles and marks them too, and leaves the game as it was.
    const hash = frozen.hash(game);
    expect(frozen.forecast(game, { months: 24 }).months).toHaveLength(24);
    expect(frozen.hash(game)).toBe(hash);
    // A save whose hedges do not hold together is refused.
    const odd = structuredClone(game);
    (odd.bank.hedges.held[0] as { value: number }).value += 100;
    expect(() => frozen.load(frozen.save(odd))).toThrow(/does not tie out/);
  });

  it('tells the player when the hedges set against a kind of balance come to more than it', () => {
    // A new bank holds its owners' money in cash, which it then lends and invests: a swap against the cash soon has nothing to hedge.
    // Its interest-rate risk is run by hand: a rule would close a swap that has outgrown what it hedges (`treasury-policies.test.ts`).
    const game = played(0);
    expect(frozen.submitDecisions(game, { modes: { rateRisk: 'manual' }, hedgeOrders: [{ kind: 'open', instrument: 'receiveFixedSwap', notional: N, termMonths: 36 }] }).ok).toBe(true);
    const told: number[] = [];
    let taken = 0;
    for (let i = 0; i < 12; i++) {
      frozen.advanceMonth(game);
      for (const alert of game.alerts) if (alert.kind === 'hedgesBeyondHedged' || alert.kind === 'hedgesUndesignated') told.push(alert.month);
      expect(game.alerts.filter((alert) => alert.kind === 'hedgeRefused')).toEqual([]);
      taken += game.bank.hedges.month.undesignated;
    }
    // Told once, in the month it came about: what outgrew the cash it hedged is no longer accounted for as a hedge.
    expect(told).toHaveLength(1);
    expect(Array.from(game.bank.hedges.beyond)).toEqual([0, 1, 0]);
    const item = frozen.hedges(game).items.find((entry) => entry.id === 'floatingAssets');
    expect(item).toMatchObject({ hedged: 10_000_000, room: 0, beyond: true });
    expect(game.bank.hedges.held).toHaveLength(1);
    const [swap] = game.bank.hedges.held;
    expect(swap?.designated).toBeLessThan(1);
    expect(taken).toBeCloseTo(N * (1 - (swap?.designated ?? 1)), -2);
    // What is still a hedge is no more than what it hedges, as the books stood at the last month end; what is not has its gains and losses in income.
    const designated = hedgeTotals(game.bank.hedges).designated[HEDGED_ITEMS.indexOf('floatingAssets')] as number;
    expect(designated).toBeLessThanOrEqual(N);
    expect(swap?.outside).toBe(Math.round((swap?.value ?? 0) * (1 - (swap?.designated ?? 1))));
    expect(checkBank(catalog, game.bank)).toEqual([]);
  });

  it('takes the part of a hedge that has outgrown what it hedges out of hedge accounting: what it had gained goes to income, and so do its gains after', () => {
    // A receive-fixed swap that has gained since it was struck, a cash-flow hedge: its gain is in other comprehensive income.
    const bank = createPlayerBank(catalog, 'Test');
    capitalize(catalog, bank, { commonStock: money.fromDollars(30_000_000), surplus: money.fromDollars(0), preOpeningCosts: money.fromDollars(0) });
    const ratesThen = rates;
    expect(openHedge(catalog, bank, 0, ratesThen, { instrument: 'receiveFixedSwap', notional: N, termMonths: 36 }, N)).toBe(N);
    const lower = moved(-0.01);
    markHedges(catalog, bank, 0, lower);
    const [swap] = bank.hedges.held;
    if (!swap) throw new Error('the swap was struck');
    const gain = swap.value;
    expect(gain).toBeGreaterThan(0);
    expect(hedgeOci(bank.hedges)).toBe(gain);
    // A quarter of it is taken out: a quarter of the gain leaves other comprehensive income for income.
    bank.hedges.outgrown[HEDGED_ITEMS.indexOf('floatingAssets')] = N / 4;
    undesignateHedges(catalog, bank, 0);
    expect(swap.designated).toBeCloseTo(0.75, 12);
    expect(swap.outside).toBe(Math.round(gain / 4));
    expect(hedgeOci(bank.hedges)).toBe(gain - Math.round(gain / 4));
    expect(ledgerBalance(catalog, bank.ledger, catalog.roles.hedgesUndesignated)).toBe(-Math.round(gain / 4));
    expect(bank.hedges.month.undesignated).toBe(N / 4);
    // Marked again at the rates it was struck at: the part still a hedge gives its gain back through other comprehensive income, the rest through income.
    markHedges(catalog, bank, 0, ratesThen);
    expect(swap.outside).toBe(Math.round(swap.value * 0.25));
    expect(hedgeOci(bank.hedges)).toBe(swap.value - swap.outside);
    expect(ledgerBalance(catalog, bank.ledger, catalog.roles.hedgesUndesignated)).toBe(-swap.outside);
    expect(checkBank(catalog, bank)).toEqual([]);
    // Closed: what the part taken out brought over its mark goes to income; the rest waits where its gains were.
    const before = ledgerBalance(catalog, bank.ledger, catalog.roles.hedgesUndesignated);
    const proceeds = closeHedge(catalog, bank, 0, ratesThen, swap.id) as number;
    const over = proceeds - swap.value;
    expect(ledgerBalance(catalog, bank.ledger, catalog.roles.hedgesUndesignated) - before).toBe(-Math.round(over * 0.25));
    expect(hedgeOci(bank.hedges)).toBe(proceeds - swap.outside - Math.round(over * 0.25));
    expect(checkBank(catalog, bank)).toEqual([]);
  });

  it('sells mortgages forward by the share the player sets, and lists the change', () => {
    const game = played(0);
    expect(frozen.submitDecisions(game, { modes: { mortgageSales: 'manual' }, mortgageForwardShare: 0, loanSales: { mortgageShare: Object.fromEntries(catalog.loans.flatMap((product, p) => (catalog.loanSale[p] ? [[product.id, 1]] : []))) } }).ok).toBe(true);
    frozen.advance(game, { target: { months: 6 }, stopOn: [] });
    expect(frozen.loanSales(game).forward).toMatchObject({ share: 0, cost: config.forwardSales.cost, sold: 0, month: { sold: 0, delivered: 0, gain: 0 } });
    expect(frozen.submitDecisions(game, { mortgageForwardShare: 1 }).ok).toBe(true);
    frozen.advanceMonth(game);
    expect(game.changes.filter((change) => change.control === 'loanSales.forwardShare').map((change) => [change.from, change.to, change.area, change.mode])).toEqual([[0, 1, 'mortgageSales', 'manual']]);
    const first = frozen.loanSales(game);
    expect(first.totals.made).toBeGreaterThan(0);
    expect(first.forward).toMatchObject({ share: 1, sold: first.totals.heldForSale > 0 ? first.forward.sold : 0 });
    expect(first.forward.month.sold).toBe(first.totals.made);
    expect(first.forward.sold).toBe(first.totals.made);
    frozen.advanceMonth(game);
    // In a game whose rates never move the forward sale only costs: an eighth of a point of what was delivered.
    const second = frozen.loanSales(game);
    expect(second.forward.month.delivered).toBe(first.totals.made);
    expect(second.forward.month.gain).toBeCloseTo(-first.totals.made * config.forwardSales.cost, 1);
  });
});

describe('hedges in an economy that moves', () => {
  const engine = createEngine(bankConfig, { checkInvariants: true, assets: fixtureAssets() });
  const aYearIn = (): GameState => {
    const game = engine.newGame({ seed: 'HEDGE-2', bankName: 'Tidewater Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
    engine.advance(game, { target: { months: 12 }, stopOn: [] });
    return game;
  };

  // Thirty forecasts: given the time other tests of many forecasts have.
  it('shows what a hedge would do to the forecast’s own net interest income, before it is ordered', () => {
    const game = aYearIn();
    // The forecast with the hedge struck today, beside the forecast without. Paying fixed gains from a rise in rates and loses by a fall.
    const untouched = engine.hash(game);
    const plain = engine.rateRisk(game, { dynamic: true });
    const hedged = engine.rateRisk(game, { dynamic: true, orders: [{ kind: 'open', instrument: 'payFixedSwap', notional: $(5_000_000), termMonths: 60 }] });
    expect(engine.hash(game)).toBe(untouched);
    expect(game.settings.hedgeOrders).toEqual([]);
    const forecast = (view: typeof plain, id: string) => view.scenarios.find((entry) => entry.id === id)?.dynamic?.[0]?.amount ?? NaN;
    expect(hedged.base.dynamic?.[0]).not.toBe(plain.base.dynamic?.[0]);
    expect(forecast(hedged, 'up200') - forecast(plain, 'up200')).toBeGreaterThan(forecast(hedged, 'down200') - forecast(plain, 'down200') + 100_000);
  }, 30_000);

  it('ties to the ledger every month, and puts cash-flow hedges into capital all in', () => {
    const game = aYearIn();
    expect(
      engine.submitDecisions(game, {
        hedgeOrders: [
          { kind: 'open', instrument: 'payFixedSwap', notional: $(2_000_000), termMonths: 24 },
          { kind: 'open', instrument: 'receiveFixedSwap', notional: $(1_000_000), termMonths: 36 },
          { kind: 'open', instrument: 'cap', notional: $(1_000_000), termMonths: 12 },
        ],
      }).ok,
    ).toBe(true);
    let marked = 0;
    for (let i = 0; i < 30; i++) {
      // Every invariant is checked each month: the hedges tie to their accounts, and capital to its components.
      engine.advanceMonth(game);
      const { bank } = game;
      const capital = bank.capital;
      if (!capital) throw new Error('capital was not measured');
      // Accumulated other comprehensive income is the marks on securities and on cash-flow hedges, after tax.
      const before = bank.securities.unrealized + bank.securities.frozenTotal + hedgeOci(bank.hedges);
      expect(capital.accumulatedOci).toBe(before - (bank.tax.dtlUnrealizedGains - bank.tax.dtaUnrealizedLosses));
      // The rules leave it out of capital; capital all in counts it.
      expect(capital.accumulatedOciIncluded).toBe(0);
      expect(capital.cet1AllIn - capital.cet1).toBe(capital.accumulatedOci + Math.round(capital.heldToMaturityGain * (1 - capital.taxRate)));
      // What a dealer owes the bank, and the cash posted with it, are weighted as a claim on a bank.
      expect(capital.items.find((item) => item.id === 'hedges')).toEqual({ id: 'hedges', exposure: hedgeTotals(bank.hedges).gains + bank.hedges.collateral, weight: config.riskWeight });
      if (hedgeOci(bank.hedges) !== 0) marked += 1;
    }
    expect(marked).toBeGreaterThan(20);
    // The cap ran its year and the pay-fixed swap its two; the receive-fixed swap is still held.
    expect(game.bank.hedges.held.map((hedge) => hedge.instrument)).toEqual(['receiveFixedSwap']);
    const reopened = engine.load(engine.save(game));
    expect(engine.hash(reopened)).toBe(engine.hash(game));
  }, 20_000);
});
