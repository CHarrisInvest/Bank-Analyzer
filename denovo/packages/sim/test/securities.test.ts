import { bankConfig, creditConfig, industryConfig, loanProducts, macroModelConfig, tiersConfig } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  accrueSecuritiesInterest,
  bankSecurities,
  beginSecuritiesMonth,
  buildCatalog,
  buildIndustryModel,
  bulletRule,
  buySecurities,
  capitalize,
  cashBalance,
  checkBank,
  classMarketValue,
  closePeriod,
  createEngine,
  createIndustryMonth,
  createIndustryState,
  createPlayerBank,
  decisionsView,
  municipalAdjustment,
  heldToMaturityGain,
  heldToMaturityOpen,
  holdingPrice,
  houseInvestmentLimits,
  industryCreditParts,
  industrySecurities,
  investmentBreaches,
  investmentLimitIds,
  ladderPurchases,
  ladderRungs,
  marketRatesFromMacro,
  markSecurities,
  maturityForDuration,
  money,
  newIssueDuration,
  NO_CYCLE,
  plannedPurchases,
  portfolioMeasures,
  securitiesCost,
  securityLadder,
  securityPoolPrice,
  securityYield,
  sellSecurities,
  shiftRates,
  spreadMultiple,
  taintHeldToMaturity,
  taintsHeldToMaturity,
  transferToHeldToMaturity,
  treasuryYield,
  type GameState,
  type InvestRule,
  type MarketRates,
  type NewGameSetup,
  type PlayerBank,
} from '../src/index';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';

const $ = money.fromDollars;
const catalog = buildCatalog(bankConfig);
const rates: MarketRates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const at = (id: string) => catalog.securities.findIndex((c) => c.id === id);
const note = at('ust_note');
const passThrough = at('agency_mbs_30');
const auto = at('abs_auto');
const accounts = bankConfig.securities.ledger;
const balanceOf = (bank: PlayerBank, code: string) => bank.ledger.balances[catalog.chart.leafByCode.get(code) as number] as number;

function newBank(): PlayerBank {
  const bank = createPlayerBank(catalog, 'Test Bank');
  capitalize(catalog, bank, { commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
  return bank;
}
/** Closes a month of securities alone: marked, interest accrued, the books checked. */
function endMonth(bank: PlayerBank, month: number, at: MarketRates = rates) {
  markSecurities(catalog, bank.securities, bank.ledger, month, at);
  accrueSecuritiesInterest(catalog, bank.securities, bank.ledger, month);
  const record = closePeriod(catalog.chart, bank.ledger);
  expect(checkBank(catalog, bank)).toEqual([]);
  return record;
}
const begin = (bank: PlayerBank, month: number, at: MarketRates = rates) => beginSecuritiesMonth(catalog, bank.securities, bank.ledger, month, { rates: at, economy: null, monthOfYear: (month % 12) + 1 });

describe('what a class yields (09 §1; appendix B §5)', () => {
  it('prices a Treasury off the curve at its own maturity, and an agency a spread over it', () => {
    expect(securityYield(catalog, rates, note, 60)).toBe(treasuryYield(rates, 60));
    expect(securityYield(catalog, rates, at('agency_debt'), 60)).toBeCloseTo(treasuryYield(rates, 60) + 0.0025, 12);
    expect(securityYield(catalog, rates, at('corp_ig'), 60)).toBeCloseTo(treasuryYield(rates, 60) + 0.011, 12);
  });

  it('prices a pass-through off the mortgage rate and a municipal bond as a share of the Treasury yield', () => {
    expect(securityYield(catalog, rates, passThrough, 360)).toBeCloseTo(0.0649 - 0.0065, 12);
    expect(securityYield(catalog, rates, at('agency_mbs_15'), 180)).toBeLessThan(securityYield(catalog, rates, passThrough, 360));
    const qualified = securityYield(catalog, rates, at('muni_go_bq'), 120);
    expect(qualified).toBeCloseTo(0.74 * 0.0447 + 0.001, 12);
    expect(qualified).toBeLessThan(securityYield(catalog, rates, at('muni_go'), 120));
    expect(securityYield(catalog, rates, at('muni_go'), 120)).toBeLessThan(securityYield(catalog, rates, at('muni_revenue'), 120));
  });

  it('widens spreads with credit markets, a corporate bond most and a Treasury not at all', () => {
    const normal = bankConfig.marketDynamics.loans.nonbank.normalSpread;
    const calm: MarketRates = { ...rates, creditSpread: normal };
    const stressed: MarketRates = { ...rates, creditSpread: normal + 0.03 };
    expect(spreadMultiple(catalog, rates)).toBe(1);
    expect(spreadMultiple(catalog, calm)).toBe(1);
    const multiple = spreadMultiple(catalog, stressed);
    expect(multiple).toBeGreaterThan(1.5);
    expect(multiple).toBeLessThanOrEqual(3);
    expect(securityYield(catalog, stressed, note, 60)).toBe(securityYield(catalog, calm, note, 60));
    // Appendix B: stress multiplies spreads by 1.5 to 3; a corporate bond takes all of the market's multiple, an agency half of what it adds.
    expect(securityYield(catalog, stressed, at('corp_ig'), 60) - treasuryYield(rates, 60)).toBeCloseTo(0.011 * multiple, 12);
    expect(securityYield(catalog, stressed, at('agency_debt'), 60) - treasuryYield(rates, 60)).toBeCloseTo(0.0025 * (1 + 0.5 * (multiple - 1)), 12);
    // A wider spread is a lower price: a corporate bond bought in calm markets is under water in stressed ones.
    const coupon = securityYield(catalog, calm, at('corp_ig'), 60);
    expect(holdingPrice(catalog, stressed, at('corp_ig'), coupon, 59, 1, 0)).toBeLessThan(holdingPrice(catalog, calm, at('corp_ig'), coupon, 59, 1, 0) - 0.03);
  });
});

describe('a pool’s price (09 §1: negative convexity)', () => {
  /** The worth of a pool's payments, added up month by month. */
  const summed = (coupon: number, marketYield: number, months: number, smm: number): number => {
    const c = coupon / 12;
    const y = marketYield / 12;
    let owed = 1;
    let worth = 0;
    for (let t = 1; t <= months; t++) {
      const left = months - t + 1;
      const scheduled = left <= 1 ? owed : c < 1e-12 ? owed / left : (owed * c) / ((1 + c) ** left - 1);
      const prepaid = (owed - scheduled) * smm;
      worth += (owed * c + scheduled + prepaid) / (1 + y) ** t;
      owed -= scheduled + prepaid;
    }
    return worth;
  };

  it('is the worth of its payments, whatever its coupon, the yield, its term and its pace', () => {
    fc.assert(
      // A coupon is nothing at all, or a basis point and more.
      fc.property(fc.oneof(fc.constant(0), fc.double({ min: 0.0001, max: 0.12, noNaN: true })), fc.double({ min: 0, max: 0.12, noNaN: true }), fc.integer({ min: 1, max: 360 }), fc.double({ min: 0, max: 0.06, noNaN: true }), (coupon, marketYield, months, smm) => {
        expect(securityPoolPrice(coupon, marketYield, months, smm)).toBeCloseTo(summed(coupon, marketYield, months, smm), 10);
      }),
      { numRuns: 2000 },
    );
  });

  it('keeps its precision where its sums are a hair from breaking down: no yield to speak of, and a pace that offsets the yield or the coupon', () => {
    const cases: [number, number, number, number][] = [];
    for (const months of [1, 2, 5, 60, 242, 360]) {
      for (const coupon of [0.0001, 0.0085, 0.05, 0.12]) {
        // Yields at and next to nothing.
        for (const marketYield of [0, 1e-13, 4.574274292679093e-10, 1e-8, 1e-6]) cases.push([coupon, marketYield, months, 0]);
        // A pace that undoes the month's discounting, or the month's coupon less its discounting, to the last place and next to it.
        for (const marketYield of [0.01, 0.045]) {
          const y = marketYield / 12;
          const c = coupon / 12;
          for (const nudge of [0, 1e-13, -1e-13, 1e-10]) {
            cases.push([coupon, -marketYield + nudge, months, y]);
            if (c > y) cases.push([coupon, marketYield, months, (c - y) / (1 + c) + nudge]);
          }
        }
      }
    }
    for (const [coupon, marketYield, months, smm] of cases) expect(securityPoolPrice(coupon, marketYield, months, smm), `${coupon} ${marketYield} ${months} ${smm}`).toBeCloseTo(summed(coupon, marketYield, months, smm), 10);
  });

  it('is par where the coupon is the yield, and nearer par the faster the pool prepays', () => {
    expect(securityPoolPrice(0.05, 0.05, 360, 0)).toBeCloseTo(1, 12);
    expect(securityPoolPrice(0.05, 0.05, 360, 0.02)).toBeCloseTo(1, 12);
    expect(securityPoolPrice(0.06, 0.04, 360, 0)).toBeGreaterThan(securityPoolPrice(0.06, 0.04, 360, 0.02));
    expect(securityPoolPrice(0.04, 0.06, 360, 0)).toBeLessThan(securityPoolPrice(0.04, 0.06, 360, 0.02));
    expect(securityPoolPrice(0.05, 0.07, 0, 0)).toBe(1);
  });

  it('gains less from a fall in rates than it loses to a rise, where a Treasury of the same duration gains more', () => {
    const coupon = securityYield(catalog, rates, passThrough, 360);
    const price = (bump: number) => holdingPrice(catalog, shiftRates(rates, bump), passThrough, coupon, 359, 1, 1);
    const gain = price(-0.02) - price(0);
    const loss = price(0) - price(0.02);
    expect(gain).toBeGreaterThan(0);
    expect(loss).toBeGreaterThan(gain * 1.5);
    // When rates fall the pool prepays, and is worth little over par; a ten-year note is worth much more.
    expect(price(-0.02)).toBeLessThan(1.06);
    const noteCoupon = securityYield(catalog, rates, note, 120);
    const notePrice = (bump: number) => holdingPrice(catalog, shiftRates(rates, bump), note, noteCoupon, 119, 1, 0);
    expect(notePrice(-0.02) - notePrice(0)).toBeGreaterThan(notePrice(0) - notePrice(0.02));
    // The portfolio's own measures say the same.
    const bank = newBank();
    begin(bank, 0);
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: passThrough, designation: 'afs', maturityMonths: 360, amount: $(10_000_000) });
    const pooled = portfolioMeasures(catalog, bank.securities, rates);
    expect(pooled.convexity).toBeLessThan(0);
    expect(pooled.durationYears).toBeGreaterThan(2);
    expect(pooled.durationYears).toBeLessThan(9);
    expect(newIssueDuration(catalog, rates, passThrough, 360)).toBeCloseTo(pooled.durationYears, 4);
  });
});

describe('a pool in the book', () => {
  it('repays every cent over its term, on schedule and ahead of it, and earns its coupon on what is owed', () => {
    const bank = newBank();
    const cash = cashBalance(catalog, bank);
    begin(bank, 0);
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: auto, designation: 'afs', maturityMonths: 60, amount: $(6_000_000) });
    const coupon = securityYield(catalog, rates, auto, 60);
    let income: number = endMonth(bank, 0).netIncome;
    let scheduled = 0;
    let prepaid = 0;
    let owed = $(6_000_000) as number;
    for (let m = 1; m <= 60; m++) {
      begin(bank, m);
      scheduled += bank.securities.month.scheduled;
      prepaid += bank.securities.month.prepaid;
      const now = securitiesCost(catalog, bank.securities).afs;
      expect(now).toBeLessThan(owed);
      owed = now;
      income += endMonth(bank, m).netIncome;
    }
    expect(owed).toBe(0);
    // What was not paid on schedule or ahead of it came due at the end.
    expect(scheduled).toBeGreaterThan($(2_000_000));
    expect(prepaid).toBeGreaterThan($(500_000));
    expect(scheduled + prepaid).toBeLessThanOrEqual($(6_000_000));
    // Loans to car buyers are repaid at 15% a year whatever rates do: about half of what a level schedule alone would leave is prepaid.
    begin(bank, 61);
    expect(bank.securities.accrued).toBe(0);
    expect(cashBalance(catalog, bank)).toBe(cash + income);
    // Interest was on what was owed: less than the coupon on the whole for five years, more than on half of it.
    expect(income).toBeLessThan($(6_000_000) * coupon * 5 * 0.6);
    expect(income).toBeGreaterThan($(6_000_000) * coupon * 5 * 0.3);
  });

  it('prepays faster when rates have fallen below its coupon, and slower when they have risen', () => {
    const paid = (bump: number): number => {
      const bank = newBank();
      begin(bank, 0);
      buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: passThrough, designation: 'htm', maturityMonths: 360, amount: $(10_000_000) });
      endMonth(bank, 0);
      let prepaid = 0;
      // Three years on, the pool is seasoned: its borrowers answer to rates in full.
      for (let m = 1; m <= 48; m++) {
        begin(bank, m, shiftRates(rates, m > 36 ? bump : 0));
        if (m > 36) prepaid += bank.securities.month.prepaid;
        endMonth(bank, m);
      }
      return prepaid;
    };
    const steady = paid(0);
    expect(paid(-0.02)).toBeGreaterThan(steady * 3);
    expect(paid(0.02)).toBeLessThan(steady);
    expect(paid(0.02)).toBeGreaterThan(steady * 0.5);
  });

  it('is marked with its own negative convexity through other comprehensive income', () => {
    const bank = newBank();
    begin(bank, 0);
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: passThrough, designation: 'afs', maturityMonths: 360, amount: $(10_000_000) });
    const up = endMonth(bank, 0, shiftRates(rates, 0.02)).otherComprehensiveIncome;
    expect(up).toBeLessThan($(-900_000));
    begin(bank, 1, shiftRates(rates, -0.02));
    const back = endMonth(bank, 1, shiftRates(rates, -0.02)).otherComprehensiveIncome;
    // The gain from where rates began is far smaller than the loss was.
    expect(bank.securities.unrealized).toBeGreaterThan(0);
    expect(bank.securities.unrealized).toBeLessThan(-up / 2);
    expect(back).toBe(bank.securities.unrealized - up);
  });
});

describe('what a holding is worth, asked many times in a month', () => {
  it('is the same whether it is reckoned afresh or read from what was kept, through trades, months and moves in rates', () => {
    const classes = ['ust_note', 'agency_debt', 'agency_mbs_30', 'agency_cmo', 'muni_go_bq', 'corp_ig', 'abs_auto'].map(at);
    const step = fc.record({ kind: fc.constantFrom('buy' as const, 'sell' as const, 'month' as const, 'rates' as const, 'spread' as const, 'ask' as const), which: fc.nat(classes.length - 1), amount: fc.integer({ min: 1, max: 4_000_000 }), share: fc.double({ min: 0, max: 1, noNaN: true }), bump: fc.double({ min: -0.02, max: 0.03, noNaN: true }), held: fc.boolean() });
    fc.assert(
      fc.property(fc.array(step, { minLength: 4, maxLength: 30 }), (steps) => {
        const bank = newBank();
        let now: MarketRates = { ...rates, creditSpread: 0.014 };
        let month = 0;
        begin(bank, month, now);
        const same = () => {
          catalog.securities.forEach((_, c) => {
            for (const designation of ['afs', 'htm'] as const) expect(classMarketValue(catalog, bank.securities, now, c, designation)).toBe(classMarketValue(catalog, bank.securities, now, c, designation, true));
          });
        };
        for (const s of steps) {
          const classIndex = classes[s.which] as number;
          const c = catalog.securities[classIndex];
          if (!c) continue;
          if (s.kind === 'buy') buySecurities(catalog, bank.securities, bank.ledger, month, now, { classIndex, designation: s.held ? 'htm' : 'afs', maturityMonths: c.maxMaturityMonths, amount: $(s.amount) });
          else if (s.kind === 'sell') sellSecurities(catalog, bank.securities, bank.ledger, month, now, classIndex, s.share);
          else if (s.kind === 'month') {
            endMonth(bank, month, now);
            month += 1;
            begin(bank, month, now);
          } else if (s.kind === 'rates') now = shiftRates(now, s.bump / 4);
          else if (s.kind === 'spread') now = { ...now, creditSpread: 0.014 + Math.abs(s.bump) };
          same();
          // And asked again at once, with nothing changed.
          same();
        }
        // The same rates in another object are the same rates.
        const copy: MarketRates = { ...now, curveMonths: [...now.curveMonths], curveYields: [...now.curveYields] };
        catalog.securities.forEach((_, c) => expect(classMarketValue(catalog, bank.securities, copy, c, 'afs')).toBe(classMarketValue(catalog, bank.securities, now, c, 'afs', true)));
      }),
      { numRuns: 60 },
    );
  });

  it('follows a rate changed in place, and a holding changed behind the book’s back', () => {
    const bank = newBank();
    begin(bank, 0);
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: note, designation: 'afs', maturityMonths: 60, amount: $(1_000_000) });
    const changing = { ...rates, curveYields: [...rates.curveYields] };
    const first = classMarketValue(catalog, bank.securities, changing, note, 'afs');
    changing.curveYields[4] = (changing.curveYields[4] as number) + 0.01;
    expect(classMarketValue(catalog, bank.securities, changing, note, 'afs')).toBeLessThan(first - $(30_000));
    const cell = (bank.securities.ladder.offsets[securityLadder(note, 'afs')] as number) + 59;
    bank.securities.ladder.rate[cell] = 0.08;
    expect(classMarketValue(catalog, bank.securities, changing, note, 'afs')).toBe(classMarketValue(catalog, bank.securities, changing, note, 'afs', true));
    expect(classMarketValue(catalog, bank.securities, changing, note, 'afs')).toBeGreaterThan(first);
  });
});

describe('held to maturity (09 §2)', () => {
  const up = shiftRates(rates, 0.015);

  it('moves a security in at fair value: the loss stays in equity, frozen, and is amortized to nothing with no effect on income', () => {
    const bank = newBank();
    begin(bank, 0);
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: note, designation: 'afs', maturityMonths: 36, amount: $(9_000_000) });
    const first = endMonth(bank, 0, up);
    const loss = bank.securities.unrealized;
    expect(loss).toBeLessThan($(-300_000));
    begin(bank, 1, up);
    markSecurities(catalog, bank.securities, bank.ledger, 1, up);
    const marked = bank.securities.unrealized;
    const equity = balanceOf(bank, '3310');
    expect(transferToHeldToMaturity(catalog, bank.securities, bank.ledger, 1, up, note, 1)).toBe($(9_000_000));
    // The mark has left the securities for sale and is carried with those held to maturity; equity has not moved.
    expect(bank.securities.unrealized).toBe(0);
    expect(bank.securities.frozenTotal).toBe(marked);
    expect(balanceOf(bank, accounts.transferred)).toBe(marked);
    expect(balanceOf(bank, accounts.heldToMaturity)).toBe($(9_000_000));
    expect(balanceOf(bank, '3310')).toBe(equity);
    const second = endMonth(bank, 1, up);
    expect(second.otherComprehensiveIncome).toBe(marked - loss);
    // From here rates may do what they like: nothing more is marked, and the frozen loss comes back month by month.
    let previous = bank.securities.frozenTotal;
    let income = 0;
    let comprehensive = 0;
    for (let m = 2; m <= 36; m++) {
      begin(bank, m, shiftRates(rates, 0.04));
      expect(bank.securities.frozenTotal).toBeGreaterThan(previous);
      previous = bank.securities.frozenTotal;
      const record = endMonth(bank, m, shiftRates(rates, 0.04));
      income += record.netIncome;
      comprehensive += record.otherComprehensiveIncome;
    }
    expect(bank.securities.frozenTotal).toBe(0);
    expect(comprehensive).toBe(-marked);
    expect(securitiesCost(catalog, bank.securities)).toEqual({ afs: 0, htm: 0 });
    // Interest was the coupon on par throughout: what the transfer froze never touched income.
    const coupon = securityYield(catalog, rates, note, 36);
    expect(first.netIncome + second.netIncome + income).toBe(Math.round(($(9_000_000) * coupon * 36) / 12));
  });

  it('keeps what is unrecorded on a held security out of the accounts and in the capital all in', () => {
    const bank = newBank();
    begin(bank, 0);
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: note, designation: 'htm', maturityMonths: 60, amount: $(10_000_000) });
    expect(endMonth(bank, 0, up).otherComprehensiveIncome).toBe(0);
    const unrecorded = heldToMaturityGain(catalog, bank.securities, up);
    expect(unrecorded).toBe(classMarketValue(catalog, bank.securities, up, note, 'htm') - $(10_000_000));
    expect(unrecorded).toBeLessThan($(-600_000));
  });

  it('is tainted by a sale of anything not about to come due: all of it becomes available for sale, and it closes for two years', () => {
    const bank = newBank();
    begin(bank, 0);
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: note, designation: 'htm', maturityMonths: 60, amount: $(4_000_000) });
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: at('agency_debt'), designation: 'htm', maturityMonths: 24, amount: $(2_000_000) });
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: note, designation: 'afs', maturityMonths: 36, amount: $(1_000_000) });
    endMonth(bank, 0, up);
    begin(bank, 1, up);
    expect(taintsHeldToMaturity(catalog, bank.securities, 1, note)).toBe(true);
    expect(taintHeldToMaturity(catalog, bank.securities, bank.ledger, 1)).toBe($(6_000_000));
    expect(securitiesCost(catalog, bank.securities)).toEqual({ afs: $(7_000_000), htm: 0 });
    expect(heldToMaturityOpen(bank.securities, 1)).toBe(false);
    expect(heldToMaturityOpen(bank.securities, 25)).toBe(false);
    expect(heldToMaturityOpen(bank.securities, 26)).toBe(true);
    expect(() => buySecurities(catalog, bank.securities, bank.ledger, 1, up, { classIndex: note, designation: 'htm', maturityMonths: 24, amount: $(1) })).toThrow(/hold nothing to maturity/);
    expect(() => transferToHeldToMaturity(catalog, bank.securities, bank.ledger, 1, up, note, 1)).toThrow(/hold nothing to maturity/);
    // The loss that no account held is now in equity.
    const record = endMonth(bank, 1, up);
    expect(record.otherComprehensiveIncome).toBeLessThan($(-250_000));
    expect(heldToMaturityGain(catalog, bank.securities, up)).toBe(0);
  });

  it('lets a security within three months of its maturity be sold without that', () => {
    const bank = newBank();
    begin(bank, 0);
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: at('ust_bill'), designation: 'htm', maturityMonths: 3, amount: $(2_000_000) });
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: at('ust_bill'), designation: 'htm', maturityMonths: 9, amount: $(2_000_000) });
    endMonth(bank, 0);
    begin(bank, 1);
    // The bill due in month 3 is two months off; the one due in month 9 is not near.
    expect(taintsHeldToMaturity(catalog, bank.securities, 1, at('ust_bill'), { dueTo: 3 })).toBe(false);
    expect(taintsHeldToMaturity(catalog, bank.securities, 1, at('ust_bill'))).toBe(true);
    const proceeds = sellSecurities(catalog, bank.securities, bank.ledger, 1, up, at('ust_bill'), 1, { designation: 'htm', dueTo: 3 });
    expect(proceeds).toBeLessThan($(2_000_000));
    expect(proceeds).toBeGreaterThan($(1_990_000));
    expect(balanceOf(bank, accounts.realizedGainsHeldToMaturity)).toBe($(2_000_000) - proceeds);
    expect(securitiesCost(catalog, bank.securities).htm).toBe($(2_000_000));
    expect(heldToMaturityOpen(bank.securities, 1)).toBe(true);
    endMonth(bank, 1);
  });

  it('releases what was frozen when a moved security is tainted or sold', () => {
    const bank = newBank();
    begin(bank, 0);
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: note, designation: 'afs', maturityMonths: 48, amount: $(5_000_000) });
    endMonth(bank, 0, up);
    begin(bank, 1, up);
    markSecurities(catalog, bank.securities, bank.ledger, 1, up);
    transferToHeldToMaturity(catalog, bank.securities, bank.ledger, 1, up, note, 0.5);
    const frozen = bank.securities.frozenTotal;
    expect(frozen).toBeLessThan(0);
    expect(securitiesCost(catalog, bank.securities)).toEqual({ afs: $(2_500_000), htm: $(2_500_000) });
    endMonth(bank, 1, up);
    begin(bank, 2, up);
    taintHeldToMaturity(catalog, bank.securities, bank.ledger, 2);
    expect(bank.securities.frozenTotal).toBe(0);
    expect(balanceOf(bank, accounts.transferred)).toBe(0);
    const record = endMonth(bank, 2, up);
    // What was frozen is marked like the rest again: equity ends where a bank that had moved nothing would have it.
    expect(bank.securities.unrealized).toBe(classMarketValue(catalog, bank.securities, up, note, 'afs') - $(5_000_000));
    expect(record.netIncome).toBeGreaterThan(0);
  });
});

describe('investing by rule (09 §2)', () => {
  const rule = (over: Partial<InvestRule> = {}): InvestRule => ({ ...bulletRule(catalog, note, 36, 'afs'), ...over });
  const mix = (shares: Record<string, number>) => catalog.securities.map((c) => shares[c.id] ?? 0);

  it('buys what it always bought where the rule is the house’s: Treasury notes at one maturity', () => {
    const bank = newBank();
    expect(plannedPurchases(catalog, bank.securities, rates, rule(), $(1_234_567), 0)).toEqual([{ classIndex: note, designation: 'afs', maturityMonths: 36, amount: $(1_234_567) }]);
    expect(plannedPurchases(catalog, bank.securities, rates, rule(), 0, 0)).toEqual([]);
  });

  it('spends every cent on its mix, a pool at its term and a bullet at the nearest maturity it comes in', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 5_000_000_00 }), fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { minLength: catalog.securities.length, maxLength: catalog.securities.length }), fc.constantFrom('bullet' as const, 'ladder' as const, 'duration' as const), fc.integer({ min: 1, max: 180 }), (amount, weights, method, maturityMonths) => {
        const total = weights.reduce((sum, w) => sum + w, 0);
        fc.pre(total > 0);
        const bank = newBank();
        const bought = plannedPurchases(catalog, bank.securities, rates, rule({ mix: weights.map((w) => w / total), method, maturityMonths }), amount, 0);
        expect(bought.reduce((sum, purchase) => sum + purchase.amount, 0)).toBe(amount);
        for (const purchase of bought) {
          const c = catalog.securities[purchase.classIndex];
          expect(purchase.amount).toBeGreaterThan(0);
          expect(purchase.maturityMonths).toBeGreaterThanOrEqual(c?.minMaturityMonths ?? 0);
          expect(purchase.maturityMonths).toBeLessThanOrEqual(c?.maxMaturityMonths ?? 0);
          // Each can be bought as it stands.
          buySecurities(catalog, bank.securities, bank.ledger, 0, rates, purchase);
        }
        expect(checkBank(catalog, bank)).toEqual([]);
      }),
      { numRuns: 60 },
    );
    const bank = newBank();
    const bought = plannedPurchases(catalog, bank.securities, rates, rule({ mix: mix({ ust_bill: 0.25, ust_note: 0.25, agency_mbs_30: 0.5 }) }), $(4_000_000), 0);
    expect(bought).toEqual([
      { classIndex: at('ust_bill'), designation: 'afs', maturityMonths: 12, amount: $(1_000_000) },
      { classIndex: note, designation: 'afs', maturityMonths: 36, amount: $(1_000_000) },
      { classIndex: passThrough, designation: 'afs', maturityMonths: 360, amount: $(2_000_000) },
    ]);
  });

  it('builds a ladder evenly, then fills its emptiest rungs', () => {
    expect(ladderRungs(catalog, note, 12, 60)).toEqual([13, 24, 36, 48, 60]);
    expect(ladderRungs(catalog, note, 24, 60)).toEqual([24, 48, 60]);
    expect(ladderRungs(catalog, at('ust_bill'), 6, 36)).toEqual([6, 12]);
    const bank = newBank();
    const rungs = ladderRungs(catalog, note, 12, 60);
    const first = ladderPurchases(catalog, bank.securities, note, 'afs', rungs, $(5_000_000));
    expect(first.map((purchase) => [purchase.maturityMonths, purchase.amount])).toEqual(rungs.map((months) => [months, $(1_000_000)]));
    for (const purchase of first) buySecurities(catalog, bank.securities, bank.ledger, 0, rates, purchase);
    // More at the 24-month rung than at the others: the next money levels the rest before it adds to that one.
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: note, designation: 'htm', maturityMonths: 20, amount: $(600_000) });
    const next = ladderPurchases(catalog, bank.securities, note, 'afs', rungs, $(2_000_000));
    expect(next.map((purchase) => [purchase.maturityMonths, purchase.amount])).toEqual([[13, $(500_000)], [36, $(500_000)], [48, $(500_000)], [60, $(500_000)]]);
    const more = ladderPurchases(catalog, bank.securities, note, 'afs', rungs, $(2_900_000));
    expect(more.map((purchase) => purchase.amount)).toEqual([$(700_000), $(100_000), $(700_000), $(700_000), $(700_000)]);
    // The cents that do not divide go to the long end.
    expect(ladderPurchases(catalog, newBank().securities, note, 'afs', [13, 24, 36], 100)).toEqual([{ classIndex: note, designation: 'afs', maturityMonths: 13, amount: 33 }, { classIndex: note, designation: 'afs', maturityMonths: 24, amount: 33 }, { classIndex: note, designation: 'afs', maturityMonths: 36, amount: 34 }]);
  });

  it('buys the maturity that brings the portfolio to its duration', () => {
    for (const years of [1.5, 3, 6]) {
      const months = maturityForDuration(catalog, rates, note, years);
      expect(newIssueDuration(catalog, rates, note, months)).toBeCloseTo(years, 1);
    }
    expect(maturityForDuration(catalog, rates, note, 0)).toBe(13);
    expect(maturityForDuration(catalog, rates, note, 40)).toBe(120);
    // A portfolio of short notes and a target of four years: the rule buys long, and the whole comes to four.
    const bank = newBank();
    begin(bank, 0);
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: note, designation: 'afs', maturityMonths: 24, amount: $(5_000_000) });
    const before = portfolioMeasures(catalog, bank.securities, rates).durationYears;
    expect(before).toBeLessThan(2);
    const bought = plannedPurchases(catalog, bank.securities, rates, rule({ method: 'duration', durationYears: 4 }), $(5_000_000), 0);
    expect(bought).toHaveLength(1);
    expect(bought[0]?.maturityMonths).toBeGreaterThan(72);
    for (const purchase of bought) buySecurities(catalog, bank.securities, bank.ledger, 0, rates, purchase);
    expect(portfolioMeasures(catalog, bank.securities, rates).durationYears).toBeCloseTo(4, 1);
    // Once it is there the rule buys at the target itself; over it, as short as the class comes.
    const steady = plannedPurchases(catalog, bank.securities, rates, rule({ method: 'duration', durationYears: 4 }), $(1_000_000), 0);
    expect(newIssueDuration(catalog, rates, note, steady[0]?.maturityMonths ?? 0)).toBeCloseTo(4, 0);
    expect(plannedPurchases(catalog, bank.securities, rates, rule({ method: 'duration', durationYears: 1 }), $(1_000_000), 0)[0]?.maturityMonths).toBe(13);
  });

  it('buys for sale what it would hold to maturity while held to maturity is closed', () => {
    const bank = newBank();
    bank.securities.heldToMaturityFrom = 12;
    expect(plannedPurchases(catalog, bank.securities, rates, rule({ heldToMaturityShare: 1 }), $(1_000_000), 5)[0]?.designation).toBe('afs');
    expect(plannedPurchases(catalog, bank.securities, rates, rule({ heldToMaturityShare: 1 }), $(1_000_000), 12)[0]?.designation).toBe('htm');
  });
});

describe('the investment policy (09 §2)', () => {
  it('flags a class the board has not allowed, a sector over its share and a portfolio too long', () => {
    const bank = newBank();
    const limits = houseInvestmentLimits(catalog);
    const ids = investmentLimitIds(catalog);
    const outside = () => ids.filter((_, i) => investmentBreaches(catalog, portfolioMeasures(catalog, bank.securities, rates), limits)[i]);
    expect(outside()).toEqual([]);
    begin(bank, 0);
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: note, designation: 'afs', maturityMonths: 36, amount: $(6_000_000) });
    expect(outside()).toEqual([]);
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: at('corp_ig'), designation: 'afs', maturityMonths: 60, amount: $(1_000_000) });
    expect(outside()).toEqual(['sector.corporate', 'class.corp_ig']);
    limits.allowed[at('corp_ig')] = true;
    limits.sectors.corporate = 0.2;
    expect(outside()).toEqual([]);
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: at('muni_go_bq'), designation: 'afs', maturityMonths: 180, amount: $(8_000_000) });
    expect(outside()).toEqual(['duration', 'sector.municipal']);
    limits.durationYears = 12;
    expect(outside()).toEqual(['sector.municipal']);
  });
});

describe('interest exempt from federal tax (17 §2)', () => {
  it('comes off taxable income, less the cost of carrying the bonds that may not be deducted', () => {
    const held = (id: string) => {
      const bank = newBank();
      begin(bank, 0);
      buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: at(id), designation: 'afs', maturityMonths: 120, amount: $(5_000_000) });
      markSecurities(catalog, bank.securities, bank.ledger, 0, rates);
      accrueSecuritiesInterest(catalog, bank.securities, bank.ledger, 0);
      return bank;
    };
    expect(municipalAdjustment(catalog, held('ust_note'))).toEqual({ interest: 0, carry: 0 });
    const qualified = held('muni_go_bq');
    const interest = qualified.securities.month.exemptQualified;
    expect(interest).toBe(Math.round(($(5_000_000) * securityYield(catalog, rates, at('muni_go_bq'), 120)) / 24));
    // A bank that pays no interest carries its bonds for nothing. State tax is computed separately.
    expect(municipalAdjustment(catalog, qualified)).toEqual({ interest, carry: 0 });
    expect(held('muni_go').securities.month.exemptOther).toBeGreaterThan(interest);
  });
});

describe('securities in a game', () => {
  const setup = (over: Partial<NewGameSetup> = {}): NewGameSetup => ({ seed: 'BOND-1', bankName: 'Ladder Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), ...over });
  const frozen = createEngine(bankConfig, { checkInvariants: true });
  const moving = createEngine(bankConfig, { checkInvariants: true, assets: fixtureAssets() });
  const refused = (engine: typeof frozen, game: GameState, patch: Parameters<typeof frozen.submitDecisions>[1]) => engine.submitDecisions(game, patch).issues.map((issue) => `${issue.control}:${issue.code}`);
  const byHand = () => {
    const game = frozen.newGame(setup({ rates, style: 'handsOn' }));
    return game;
  };

  it('checks an investing rule and the trades queued, and refuses the whole patch for one fault', () => {
    const game = byHand();
    expect(refused(frozen, game, { securitiesPolicy: { mix: { ust_note: 0.5, agency_mbs_30: 0.4 } } })).toEqual(['securitiesPolicy.mix:outOfRange']);
    expect(refused(frozen, game, { securitiesPolicy: { mix: { ust_note: 0.5, nothing: 0.5 } } })).toEqual(['securitiesPolicy.mix.nothing:unknown']);
    expect(refused(frozen, game, { securitiesPolicy: { method: 'guess' as never, ladderStepMonths: 0, durationYears: 31 } })).toEqual(['securitiesPolicy.method:unknown', 'securitiesPolicy.ladderStepMonths:outOfRange', 'securitiesPolicy.durationYears:outOfRange']);
    // A maturity is checked against the bullets the rule buys: a rule of pools alone has no use for one.
    expect(refused(frozen, game, { securitiesPolicy: { mix: { ust_bill: 0.5, agency_mbs_30: 0.5 }, maturityMonths: 36 } })).toEqual(['securitiesPolicy.maturityMonths:outOfRange']);
    expect(refused(frozen, game, { securitiesPolicy: { mix: { agency_mbs_30: 1 }, maturityMonths: 36 } })).toEqual([]);
    expect(game.settings.securitiesPolicy.mix[passThrough]).toBe(1);
    expect(refused(frozen, game, { securitiesPolicy: { classId: 'ust_note', method: 'ladder', ladderStepMonths: 12, maturityMonths: 60 } })).toEqual([]);
    expect(decisionsView(catalog, game).securitiesPolicy).toMatchObject({ classId: 'ust_note', method: 'ladder', ladderStepMonths: 12, maturityMonths: 60, mix: [{ classId: 'ust_note', share: 1 }] });
    expect(
      refused(frozen, game, {
        orders: [
          { kind: 'ladder', classIndex: passThrough, designation: 'afs', stepMonths: 12, longestMonths: 360, amount: $(1_000_000) },
          { kind: 'ladder', classIndex: note, designation: 'afs', stepMonths: 0, longestMonths: 240, amount: $(1_000_000) },
          { kind: 'sell', classIndex: note, share: 0.5, dueFrom: 30, dueTo: 20 },
          { kind: 'transfer', to: 'htm', classIndex: 99, share: 2 },
          { kind: 'transfer', to: 'sideways' as never },
        ],
      }),
    ).toEqual(['orders.0.classIndex:notAllowed', 'orders.1.longestMonths:outOfRange', 'orders.1.stepMonths:outOfRange', 'orders.2.dueTo:outOfRange', 'orders.3.classIndex:unknown', 'orders.3.share:outOfRange', 'orders.4:unknown']);
    expect(game.settings.orders).toEqual([]);
    expect(refused(frozen, game, { investmentLimits: { durationYears: 99, sectors: { mortgage: 1.5, nowhere: 0.5 } as never, allowed: { nothing: true } } })).toEqual(['investmentLimits.durationYears:outOfRange', 'investmentLimits.sectors.mortgage:outOfRange', 'investmentLimits.sectors.nowhere:unknown', 'investmentLimits.allowed.nothing:unknown']);
    expect(refused(frozen, game, { investmentLimits: { durationYears: 7, sectors: { municipal: 0.5 }, allowed: { corp_ig: true } } })).toEqual([]);
    expect(game.settings.investmentLimits).toMatchObject({ durationYears: 7, sectors: { municipal: 0.5, mortgage: 0.6 } });
    expect(game.settings.investmentLimits.allowed[at('corp_ig')]).toBe(true);
  });

  it('fills a ladder, moves securities into held to maturity, and taints it by a sale, with every step in the change list and the read model', () => {
    const game = byHand();
    frozen.advanceMonth(game);
    expect(refused(frozen, game, { orders: [{ kind: 'ladder', classIndex: note, designation: 'afs', stepMonths: 12, longestMonths: 60, amount: $(10_000_000) }, { kind: 'buy', classIndex: passThrough, designation: 'afs', maturityMonths: 360, amount: $(4_000_000) }] })).toEqual([]);
    const bought = frozen.advanceMonth(game);
    expect(bought.changes.filter((entry) => entry.area === 'securities').map((entry) => [entry.control, entry.to])).toEqual([['securities.bought.ust_note', $(10_000_000)], ['securities.bought.agency_mbs_30', $(4_000_000)]]);
    let view = frozen.securities(game);
    expect(view.lots.map((lot) => [lot.classId, lot.monthsLeft, lot.par])).toEqual([['ust_note', 12, 2_000_000], ['ust_note', 23, 2_000_000], ['ust_note', 35, 2_000_000], ['ust_note', 47, 2_000_000], ['ust_note', 59, 2_000_000], ['agency_mbs_30', 359, 4_000_000]]);
    expect(view.totals.par).toBe(14_000_000);
    expect(view.totals.durationYears).toBeGreaterThan(2.5);
    expect(view.totals.durationYears).toBeLessThan(4.5);
    // The pass-through is 29% of the portfolio, inside the house's 60%; what it will repay is spread over its thirty years.
    expect(view.policy.breaches).toEqual([]);
    expect(view.policy.limits.find((limit) => limit.id === 'sector.mortgage')?.value).toBeCloseTo(4 / 14, 2);
    expect(view.principalDue.length).toBe(360);
    expect(view.principalDue.reduce((sum, amount) => sum + amount, 0)).toBeCloseTo(14_000_000, 0);
    expect(view.lots.at(-1)?.prepaymentCpr).toBeGreaterThan(0.005);
    expect(view.classes.find((c) => c.id === 'corp_ig')).toMatchObject({ allowed: false, sector: 'corporate' });
    expect(view.classes.find((c) => c.id === 'ust_note')?.quotes.map((quote) => quote.maturityMonths)).toEqual([13, 24, 36, 60, 84, 120]);

    // The two longest rungs go into held to maturity: named by the months they come due in, which the read model gives.
    const long = view.lots.filter((lot) => lot.classId === 'ust_note' && lot.monthsLeft > 40).map((lot) => lot.dueMonth);
    expect(refused(frozen, game, { orders: [{ kind: 'transfer', to: 'htm', classIndex: note, share: 1, dueFrom: Math.min(...long), dueTo: Math.max(...long) }] })).toEqual([]);
    const moved = frozen.advanceMonth(game);
    expect(moved.changes.filter((entry) => entry.area === 'securities').map((entry) => [entry.control, entry.to])).toEqual([['securities.transferred.ust_note', $(4_000_000)]]);
    view = frozen.securities(game);
    expect(view.totals.heldToMaturity.carried).toBeCloseTo(4_000_000, -4);
    expect(view.lots.filter((lot) => lot.designation === 'htm').map((lot) => lot.dueMonth)).toEqual(long);
    expect(view.lastMonth.transferred).toBe(4_000_000);
    expect(view.lastMonth.scheduled + view.lastMonth.prepaid).toBeGreaterThan(3_000);

    // Half of one held lot is sold, out of held to maturity: what is left there becomes available for sale, the player is told, and it closes.
    expect(refused(frozen, game, { orders: [{ kind: 'sell', classIndex: note, share: 0.5, designation: 'htm', dueFrom: long[1] as number, dueTo: long[1] as number }] })).toEqual([]);
    const sold = frozen.advanceMonth(game);
    expect(sold.changes.filter((entry) => entry.area === 'securities').map((entry) => entry.control)).toEqual(['securities.sold.ust_note', 'securities.reclassified']);
    expect(sold.alerts.find((alert) => alert.kind === 'heldToMaturityTainted')).toMatchObject({ amount: $(3_000_000) });
    view = frozen.securities(game);
    expect(view.totals.heldToMaturity.carried).toBe(0);
    expect(view.heldToMaturity).toMatchObject({ open: false, opensMonth: 3 + 1 + 24, frozen: 0 });
    expect(view.lots.find((lot) => lot.dueMonth === long[1])?.par).toBe(1_000_000);
    expect(refused(frozen, game, { orders: [{ kind: 'buy', classIndex: note, designation: 'htm', maturityMonths: 24, amount: $(1_000_000) }] })).toEqual(['orders.0.designation:notAllowed']);
    expect(refused(frozen, game, { orders: [{ kind: 'transfer', to: 'htm', classIndex: note, share: 1 }] })).toEqual(['orders.0.to:notAllowed']);
    // A save in the middle of all this opens to the same game.
    const reopened = frozen.load(frozen.save(game));
    expect(frozen.hash(reopened)).toBe(frozen.hash(game));
    frozen.advance(game, { target: { months: 30 }, stopOn: [] });
    frozen.advance(reopened, { target: { months: 30 }, stopOn: [] });
    expect(frozen.hash(reopened)).toBe(frozen.hash(game));
    expect(frozen.securities(game).heldToMaturity.open).toBe(true);
    expect(refused(frozen, game, { orders: [{ kind: 'buy', classIndex: note, designation: 'htm', maturityMonths: 24, amount: $(1_000_000) }] })).toEqual([]);
  });

  it('invests spare cash by the rule inside the investment policy, tells the player once when the portfolio leaves the policy, and holds every invariant', () => {
    const game = moving.newGame(setup({ seed: 'BOND-2' }));
    expect(refused(moving, game, { securitiesPolicy: { mix: { ust_note: 0.3, agency_mbs_30: 0.3, muni_go_bq: 0.2, corp_ig: 0.2 }, method: 'ladder', ladderStepMonths: 12, maturityMonths: 60, heldToMaturityShare: 1 } })).toEqual([]);
    const told: string[] = [];
    let invested = 0;
    for (let m = 0; m < 36; m++) {
      // A year and a half in the board forbids a class the bank holds, and cuts the most it may hold of a sector it is well into.
      if (m === 18) expect(refused(moving, game, { investmentLimits: { allowed: { muni_go_bq: false }, sectors: { mortgage: 0.1 } } })).toEqual([]);
      const turn = moving.advanceMonth(game);
      for (const alert of turn.alerts) if (alert.kind === 'investmentPolicyBreached') told.push(alert.policy ?? '');
      for (const entry of turn.changes) if (entry.control === 'securities.invested') invested += entry.to as number;
    }
    expect(game.status).toBe('active');
    expect(invested).toBeGreaterThan($(10_000_000));
    // The rule buys nothing the policy does not allow (Phase 5 stage 10): what it would have put into corporate bonds went to its other classes. What the board then forbade of what was held is told once, in the month it came about.
    expect(told.sort()).toEqual(['class.muni_go_bq', 'sector.mortgage']);
    const view = moving.securities(game);
    expect(view.classes.filter((c) => c.marketValue > 0).map((c) => c.id)).toEqual(['ust_note', 'agency_mbs_30', 'muni_go_bq']);
    expect(view.totals.availableForSale.cost).toBe(0);
    expect(view.lastMonth.exemptInterest).toBeGreaterThan(0);
    // What no account holds is in the capital all in, after tax, and nowhere in the capital of the rules.
    const capital = game.bank.capital;
    if (!capital) throw new Error('capital is measured every month');
    expect(capital.heldToMaturityGain).not.toBe(0);
    expect(capital.cet1AllIn - capital.cet1).toBe(Math.round(capital.heldToMaturityGain * (1 - capital.taxRate)) + capital.accumulatedOci - capital.accumulatedOciIncluded);
    expect(view.allIn?.heldToMaturityGain).toBe(capital.heldToMaturityGain / 100);
    expect(capital.tangibleEquityAllIn - capital.tangibleEquity).toBe(Math.round(capital.heldToMaturityGain * (1 - capital.taxRate)));
    const value = moving.valuation(game).current;
    expect(value?.capital.allIn).toBe(capital.cet1AllIn);
    expect(value?.capital.gap).toBe(capital.cet1 - capital.cet1AllIn);
    expect(value?.claim.book).toBe(capital.tangibleEquity);
    expect(value?.claim.economic).toBe(capital.tangibleEquityAllIn);
    expect(value?.power.exempt).toBeGreaterThan(0);
    // A forecast runs on the same books.
    expect(moving.forecast(game, { months: 12 }).months.length).toBe(12);
  });

  it('pays less tax holding municipal bonds than Treasuries, and earns less before it', () => {
    const play = (classId: string) => {
      const game = frozen.newGame(setup({ rates, seed: 'BOND-3' }));
      expect(refused(frozen, game, { securitiesPolicy: { classId, maturityMonths: 120 }, investmentLimits: { sectors: { municipal: 1 }, durationYears: 15 } })).toEqual([]);
      frozen.advance(game, { target: { months: 96 }, stopOn: [] });
      let exempt = 0;
      const tax = game.bank.ledger.periods.slice(-12).reduce((sum, period) => sum + ((period.activity[catalog.chart.leafByCode.get(catalog.roles.currentTax) as number] as number) ?? 0), 0);
      const { federalEvidence, stateEvidence, forecastPretax } = game.bank.tax;
      expect(forecastPretax).toBeGreaterThan(0);
      expect(stateEvidence.forecast).toBe(forecastPretax);
      if (classId === 'ust_note') expect(federalEvidence.forecast).toBe(forecastPretax);
      else {
        expect(federalEvidence.forecast).toBeLessThan(forecastPretax as number);
        if ((federalEvidence.forecast ?? 0) <= 0) {
          expect(federalEvidence.loss + federalEvidence.timing).toBe(0);
        }
      }
      exempt += game.bank.securities.month.exemptQualified;
      return { tax, exempt, pretax: game.summaries.slice(-12).reduce((sum, month) => sum + month.pretaxIncome, 0), status: game.status };
    };
    const treasuries = play('ust_note');
    const municipal = play('muni_go_bq');
    expect(treasuries.exempt).toBe(0);
    expect(municipal.exempt).toBeGreaterThan(0);
    expect(municipal.pretax).toBeLessThan(treasuries.pretax);
    if (treasuries.tax > 0) expect(municipal.tax).toBeLessThan(treasuries.tax);
  });
});

describe('the other banks’ securities, marked (09 §3)', () => {
  const M = 1_000_000;
  const banks = FIXTURE_BANKS.map((bank, b) => (b === 0 ? { ...bank, values: { ...bank.values, secUnrealizedGain: -8 * M, secHeldToMaturity: 40 * M } } : bank));
  const model = buildIndustryModel(industryConfig, tiersConfig, [6, 6, 12, 12, 24], industryFixture({ banks }), industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig }));
  const quiet = { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false };

  it('starts from what each bank reported, held within half its securities', () => {
    const state = createIndustryState(model, rates);
    expect(state.securitiesGain[0]).toBe(-8 * M);
    expect(state.securitiesGain[1]).toBe(0);
    const held = bankSecurities(model, state, 0);
    expect(held).toMatchObject({ cost: 100 * M, unrealized: -8 * M, heldToMaturityShare: 0.4 });
    // The marks on what is for sale are already in its equity; those on what is held to maturity are not: 40% of the loss, after tax.
    expect(held.equityAllIn - held.equity).toBeCloseTo(-8 * M * 0.4 * (1 - industryConfig.behavior.tax.defaultRate), 3);
    const wild = buildIndustryModel(industryConfig, tiersConfig, [6, 6, 12, 12, 24], industryFixture({ banks: FIXTURE_BANKS.map((bank, b) => (b === 0 ? { ...bank, values: { ...bank.values, secUnrealizedGain: -900 * M } } : bank)) }), industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig }));
    expect(wild.securitiesFacts.unrealizedGain[0]).toBe(-50 * M);
  });

  it('pulls the mark toward nothing as securities come due, and moves it with yields', () => {
    const month = createIndustryMonth(model);
    const still = createIndustryState(model, rates);
    for (let i = 0; i < 12; i++) {
      month.decide(still, rates);
      month.resolve(still, quiet);
    }
    expect(still.securitiesGain[0]).toBeGreaterThan(-8 * M);
    expect(still.securitiesGain[0]).toBeLessThan(-3 * M);
    expect(still.securitiesGain[1]).toBe(0);
    // Yields a point and a half higher: every bank that holds securities is under water, the longer its holdings the more.
    const up = shiftRates(rates, 0.015);
    const risen = createIndustryState(model, rates);
    month.decide(risen, up);
    month.resolve(risen, { ...quiet, rates: up });
    expect(risen.securitiesGain[0]).toBeLessThan(-9.5 * M);
    expect((risen.securitiesGain[1] as number) / bankSecurities(model, risen, 1).cost).toBeLessThan(-0.015);
    expect(bankSecurities(model, risen, 0).equityAllInRatio).toBeLessThan(bankSecurities(model, still, 0).equityAllInRatio);
    const all = industrySecurities(model, risen, 1);
    expect(all.unrealized).toBeLessThan(0);
    expect(all.thinBanks).toBe(model.count);
    // And back: the loss is undone, but for what a month of pulling to par does.
    month.decide(risen, rates);
    month.resolve(risen, quiet);
    expect(risen.securitiesGain[0]).toBeGreaterThan(-8.2 * M);
    expect(risen.securitiesGain[0]).toBeLessThan(-6.5 * M);
  });
});
