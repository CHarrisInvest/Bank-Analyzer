import { marketDynamicsConfig, marketDynamicsSchema } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { createLoanDemand, demandMultiple, loanDemand, nonbankMultiple, type DemandInputs } from '../src/index';

const dynamics = marketDynamicsConfig;
const { demand, nonbank } = dynamics.loans;
/** An economy at rest: no gap, prices growing as they normally do, rates and spreads where they were. */
const rest: DemandInputs = {
  outputGap: 0,
  unemploymentGap: 0,
  housePrices: demand.normalGrowth.housePrices,
  commercialRealEstate: demand.normalGrowth.commercialRealEstate,
  vehiclePrices: demand.normalGrowth.vehiclePrices,
  farmPrices: demand.normalGrowth.farmPrices,
  rateRise: 0,
  rateFall: 0,
  spread: 0,
  tighteningConsumer: 0,
  tighteningBusiness: 0,
  tighteningCommercialRealEstate: 0,
};
const markets = [...Object.keys(demand.markets), 'somethingElse'];

describe('what moves each loan market', () => {
  it('leaves every market where it is in an economy at rest', () => {
    for (const market of markets) {
      expect(demandMultiple(dynamics, market, rest), market).toBe(1);
      expect(nonbankMultiple(dynamics, market, rest), market).toBe(1);
    }
  });

  it('moves each kind of lending with what it is lent for', () => {
    const boom = { ...rest, outputGap: 0.02 };
    const slump = { ...rest, outputGap: -0.04 };
    for (const market of markets) {
      expect(demandMultiple(dynamics, market, boom), market).toBeGreaterThan(1);
      expect(demandMultiple(dynamics, market, slump), market).toBeLessThan(1);
    }
    // Business lending answers to the cycle more than home lending does; a market the config does not name answers as every loan did before.
    expect(demandMultiple(dynamics, 'ci', slump)).toBeLessThan(demandMultiple(dynamics, 'mortgage', slump));
    expect(demandMultiple(dynamics, 'somethingElse', slump)).toBeCloseTo(Math.exp((demand.default.outputGap ?? 0) * -0.04), 12);
    // House prices move home lending and building, not business lending; commercial property prices the reverse.
    const housing = { ...rest, housePrices: rest.housePrices + 0.08 };
    expect(demandMultiple(dynamics, 'mortgage', housing)).toBeCloseTo(Math.exp((demand.markets.mortgage?.housePrices ?? 0) * 0.08), 12);
    expect(demandMultiple(dynamics, 'construction1to4', housing)).toBeGreaterThan(demandMultiple(dynamics, 'mortgage', housing));
    expect(demandMultiple(dynamics, 'ci', housing)).toBe(1);
    expect(demandMultiple(dynamics, 'creOffice', { ...rest, commercialRealEstate: -0.1 })).toBeLessThan(1);
    expect(demandMultiple(dynamics, 'mortgage', { ...rest, commercialRealEstate: -0.1 })).toBe(1);
    // Dearer money holds back the lending that is most sensitive to it; farm prices move farm lending.
    const dearer = { ...rest, rateRise: 0.03 };
    expect(demandMultiple(dynamics, 'mortgage', dearer)).toBeLessThan(1);
    expect(demandMultiple(dynamics, 'card', dearer)).toBe(1);
    expect(demandMultiple(dynamics, 'farmland', { ...rest, farmPrices: 0.3 })).toBeGreaterThan(1);
    // Never past the limits.
    expect(demandMultiple(dynamics, 'ci', { ...rest, outputGap: -1 })).toBe(demand.lowest);
    expect(demandMultiple(dynamics, 'ci', { ...rest, outputGap: 1 })).toBe(demand.highest);
  });

  it('has other lenders compete harder for home loans when rates fall, and for property and business loans when banks tighten', () => {
    expect(nonbankMultiple(dynamics, 'mortgage', { ...rest, rateFall: 0.01 })).toBeCloseTo(Math.exp((nonbank.markets.mortgage?.rateFall ?? 0) * 0.01), 12);
    expect(nonbankMultiple(dynamics, 'personal', { ...rest, spread: 0.01 })).toBeLessThan(1);
    expect(nonbankMultiple(dynamics, 'creOffice', { ...rest, tighteningCommercialRealEstate: 0.4 })).toBeGreaterThan(1);
    expect(nonbankMultiple(dynamics, 'ci', { ...rest, tighteningBusiness: 0.4 })).toBeGreaterThan(1);
    expect(nonbankMultiple(dynamics, 'ci', { ...rest, tighteningCommercialRealEstate: 0.4 })).toBe(1);
    expect(nonbankMultiple(dynamics, 'auto', { ...rest, rateFall: 0.02, spread: 0.02 })).toBe(1);
    expect(nonbankMultiple(dynamics, 'mortgage', { ...rest, rateFall: 1 })).toBe(nonbank.highest);
    expect(nonbankMultiple(dynamics, 'personal', { ...rest, spread: 1 })).toBe(nonbank.lowest);
  });

  it('gives a month its shift of growth, its season and the pull of other lenders, market by market', () => {
    const out = createLoanDemand(markets.length);
    expect(Array.from(out.season)).toEqual(markets.map(() => 1));
    const slump = { ...rest, outputGap: -0.03, rateFall: 0.01 };
    loanDemand(dynamics, markets, slump, 0.1, 6, out);
    markets.forEach((market, m) => {
      expect(out.shift[m], market).toBeCloseTo(0.1 * (demandMultiple(dynamics, market, slump) - 1), 12);
      expect(out.season[m], market).toBe(demand.markets[market]?.seasonal?.[5] ?? 1);
      expect(out.nonbank[m], market).toBe(nonbankMultiple(dynamics, market, slump));
    });
    // Home loans are made in summer more than in winter; a year's months come to a year.
    const mortgage = markets.indexOf('mortgage');
    const january = loanDemand(dynamics, markets, rest, 0.1, 1, createLoanDemand(markets.length)).season[mortgage] as number;
    expect(out.season[mortgage]).toBeGreaterThan(january);
    let year = 0;
    for (let month = 1; month <= 12; month++) year += loanDemand(dynamics, markets, rest, 0.1, month, out).season[mortgage] as number;
    expect(year).toBeCloseTo(12, 9);
  });

  it('refuses a season whose months do not come to a year', () => {
    const withSeason = (seasonal: number[]) => marketDynamicsSchema.safeParse({ ...dynamics, loans: { ...dynamics.loans, demand: { ...demand, markets: { ...demand.markets, mortgage: { ...demand.markets.mortgage, seasonal } } } } }).success;
    expect(withSeason(new Array<number>(12).fill(1))).toBe(true);
    expect(withSeason(new Array<number>(12).fill(1.1))).toBe(false);
    expect(withSeason(new Array<number>(11).fill(1))).toBe(false);
  });
});
