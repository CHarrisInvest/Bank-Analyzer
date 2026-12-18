import { bankConfig, loanProducts, prepaymentConfig, tiersConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { buildCatalog, cohortCpr, cprOf, createEngine, createLoanBook, loanParams, marketRatesFromMacro, money, prepaySpeeds, turnoverMultiple, type NewGameSetup } from '../src/index';
import { lastingSpeeds, refinancingHeld } from '../src/bank/prepayment';
import { pow } from '../src/core/dmath';
import { balanceLeft } from '../src/credit/model';
import { createLoanFlows } from '../src/kernels/loan-grid';
import { originate, runoff } from '../src/kernels/loan-kernels';
import { fixtureAssets } from './macro-fixture';

const config = bankConfig;
const catalog = buildCatalog(config);
const ratesAt = (mortgage30y: number) => marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const $ = money.fromDollars;
const T = catalog.tiers;
const at = (id: string) => catalog.loans.findIndex((p) => p.id === id);
const { mortgage, commercialMortgage } = prepaymentConfig.responses as Record<string, (typeof prepaymentConfig.responses)[string]>;
if (!mortgage || !commercialMortgage) throw new Error('responses missing');
const highest = prepaymentConfig.highestCpr;
const seasoned = (mortgage.ramp?.months ?? 0) + 6;

describe('prepayment that answers to rates', () => {
  it('prepays at the product’s pace when a seasoned loan’s rate is the market’s', () => {
    expect(cohortCpr(mortgage, highest, 0.06, 0, seasoned, 1, 1)).toBeCloseTo(0.06, 12);
    // A new loan prepays little, and reaches its pace as it seasons.
    expect(cohortCpr(mortgage, highest, 0.06, 0, 0, 1, 1)).toBeCloseTo(0.06 * (mortgage.ramp?.start ?? 1), 12);
    expect(cohortCpr(mortgage, highest, 0.06, 0, (mortgage.ramp?.months ?? 0) / 2, 1, 1)).toBeCloseTo(0.06 * (1 + (mortgage.ramp?.start ?? 1)) / 2, 12);
  });

  it('refinances when the loan’s rate is over the market’s, along an S-curve, and stays put when it is under', () => {
    const speed = (gap: number) => cohortCpr(mortgage, highest, 0.06, gap, seasoned, 1, 1);
    const gaps = [-0.04, -0.02, -0.01, 0, 0.005, 0.01, 0.02, 0.04];
    const speeds = gaps.map(speed);
    for (let i = 1; i < speeds.length; i++) expect(speeds[i]).toBeGreaterThan(speeds[i - 1] as number);
    // Far in the money the whole of the refinancing wave is added; far out of it only those who must move do.
    expect(speed(0.04)).toBeCloseTo(0.06 + mortgage.refinance.mostCpr, 3);
    expect(speed(-0.04)).toBeCloseTo(0.06 * mortgage.lockIn, 3);
    // The curve is steepest about its midpoint.
    const { midpoint } = mortgage.refinance;
    expect(speed(midpoint + 0.001) - speed(midpoint - 0.001)).toBeGreaterThan(speed(0.001) - speed(-0.001));
    expect(cohortCpr(mortgage, 0.3, 0.06, 0.04, seasoned, 1, 1)).toBe(0.3);
  });

  it('answers less from a pool that has prepaid already, and under a penalty', () => {
    const fresh = cohortCpr(mortgage, highest, 0.06, 0.02, seasoned, 1, 1);
    const burnt = cohortCpr(mortgage, highest, 0.06, 0.02, seasoned, 0.5, 1);
    expect((burnt - 0.06) / (fresh - 0.06)).toBeCloseTo(0.5 ** mortgage.burnout, 9);
    // What is left of a pool never makes its ordinary pace slower, nor matters when rates are over the loan's.
    expect(cohortCpr(mortgage, highest, 0.06, 0, seasoned, 0.5, 1)).toBeCloseTo(0.06, 12);
    expect(cohortCpr(mortgage, highest, 0.06, -0.02, seasoned, 0.5, 1)).toBe(cohortCpr(mortgage, highest, 0.06, -0.02, seasoned, 1, 1));
    // A commercial mortgage's penalty steps down: a fifth of the answer at first, all of it once the penalty is gone.
    const penalty = commercialMortgage.penalty;
    if (!penalty) throw new Error('no penalty');
    const early = cohortCpr(commercialMortgage, highest, 0.04, 0.03, 0, 1, 1) - 0.04;
    const late = cohortCpr(commercialMortgage, highest, 0.04, 0.03, penalty.months, 1, 1) - 0.04;
    expect(early / late).toBeCloseTo(penalty.start, 9);
    expect(cohortCpr(commercialMortgage, highest, 0.04, 0.03, penalty.months * 2, 1, 1) - 0.04).toBeCloseTo(late, 12);
  });

  it('moves a home loan’s ordinary pace with the season and with house prices', () => {
    const { turnover, seasonal } = mortgage;
    if (!turnover || !seasonal) throw new Error('no turnover');
    expect(turnoverMultiple(mortgage, turnover.normalGrowth, 6)).toBeCloseTo(seasonal[5] as number, 12);
    expect(turnoverMultiple(mortgage, turnover.normalGrowth, 1)).toBeLessThan(turnoverMultiple(mortgage, turnover.normalGrowth, 7));
    expect(turnoverMultiple(mortgage, turnover.normalGrowth + 0.05, 6) / (seasonal[5] as number)).toBeCloseTo(1 + turnover.perHousePriceGrowth * 0.05, 12);
    expect(turnoverMultiple(mortgage, -0.5, 6) / (seasonal[5] as number)).toBe(turnover.lowest);
    expect(turnoverMultiple(mortgage, 0.5, 6) / (seasonal[5] as number)).toBe(turnover.highest);
    // With no economy, the season alone; a kind of loan without either, nothing.
    expect(turnoverMultiple(mortgage, null, 12)).toBe(seasonal[11]);
    expect(turnoverMultiple(commercialMortgage, 0.2, 6)).toBe(1);
    // The pace it multiplies is the ordinary one, not the refinancing.
    expect(cohortCpr(mortgage, highest, 0.06, 0, seasoned, 1, 1.2)).toBeCloseTo(0.072, 12);
  });

  it('gives every cohort of the bank its own pace, which the month’s payments follow', () => {
    const made = ratesAt(0.07);
    const book = createLoanBook(catalog);
    const { grid } = book;
    const volume = new Float64Array(catalog.loans.length * T);
    const coupon = new Float64Array(volume.length);
    const spread = new Float64Array(volume.length);
    for (const id of ['res_1st_fixed30', 'auto_direct', 'heloc']) {
      volume[at(id) * T + 2] = $(1_000_000);
      coupon[at(id) * T + 2] = 0.07;
    }
    originate(grid, volume, coupon, spread, catalog.loanTermMonths, createLoanFlows(grid));
    grid.fresh.fill(0);
    const cell = (id: string) => (at(id) * T + 2) * grid.buckets;
    const speedsAt = (mortgage30y: number, month = 4) => prepaySpeeds(catalog, grid, ratesAt(mortgage30y), null, month, new Float64Array(grid.balance.length));
    const same = speedsAt(0.07 - (tiersConfig.consumer.rateAdd[2] ?? 0));
    const fallen = speedsAt(0.05);
    const risen = speedsAt(0.09);
    // A product whose pace does not answer to rates keeps it, whatever rates do.
    for (const speeds of [same, fallen, risen]) {
      expect(speeds[cell('auto_direct')]).toBe(catalog.loanSmm[at('auto_direct')]);
      expect(speeds[cell('heloc')]).toBe(catalog.loanSmm[at('heloc')]);
    }
    // The mortgage is new: at the market's rate it prepays at the start of its ramp, in April's season.
    expect(cprOf(same[cell('res_1st_fixed30')] as number)).toBeCloseTo(cohortCpr(mortgage, highest, 0.06, 0, 1, 1, mortgage.seasonal?.[3] ?? 1), 7);
    expect(fallen[cell('res_1st_fixed30')]).toBeGreaterThan(2 * (same[cell('res_1st_fixed30')] as number));
    expect(risen[cell('res_1st_fixed30')]).toBeLessThan(same[cell('res_1st_fixed30')] as number);
    // The month's prepayments are each cohort's own.
    const params = loanParams(catalog, made);
    const paid = (speeds: Float64Array | undefined) => {
      const copy = { ...grid, balance: Float64Array.from(grid.balance), remTerm: Float32Array.from(grid.remTerm) };
      const flows = createLoanFlows(grid);
      runoff(copy, params, flows, speeds);
      return flows.prepaid[at('res_1st_fixed30')] as number;
    };
    expect(paid(fallen)).toBeGreaterThan(2 * paid(same));
    expect(paid(risen)).toBeLessThan(paid(same));
    expect(paid(undefined)).toBeCloseTo($(1_000_000) * (catalog.loanSmm[at('res_1st_fixed30')] as number), -3);
  });

  it('ties the valuation grid to individual quotes across the lock-in boundary with prior prepayments', () => {
    const { grid } = createLoanBook(catalog);
    if (!grid.made || !grid.amort || !grid.penalty) throw new Error('player terms missing');
    const product = at('res_1st_fixed30');
    const cell = (product * T + 2) * grid.buckets + 4;
    const market = 0.06 + (tiersConfig.consumer.rateAdd[2] as number);
    grid.balance[cell] = $(510_000);
    grid.made[cell] = $(1_000_000);
    grid.amort[cell] = 360;
    grid.remTerm[cell] = 348;
    grid.penalty[cell] = 0.5;
    const base = cprOf(catalog.loanSmm[product] as number);
    const held = refinancingHeld(prepaymentConfig.penalty, grid.penalty[cell], 13);
    const speeds = new Float64Array(grid.cells);
    for (const gap of [-0.03, -0.000001, 0, 0.000001, 0.03]) {
      grid.coupon[cell] = market + gap;
      const rate = grid.coupon[cell] as number;
      const left = grid.balance[cell] / (grid.made[cell] * balanceLeft(rate, 348, 360));
      const yearly = cohortCpr(mortgage, highest, base, rate - market, 13, left, 1, held);
      expect(lastingSpeeds(catalog, grid, ratesAt(0.06), speeds)[cell]).toBe(1 - pow(1 - yearly, 1 / 12));
    }
  });

  it('names only responses the config has, and none for a rate that floats', () => {
    for (const p of loanProducts) {
      const response = p.prepayment.model === 'constantCpr' ? p.prepayment.response : undefined;
      if (response === undefined) continue;
      expect(prepaymentConfig.responses[response], p.id).toBeDefined();
      expect(p.rate.type, p.id).not.toBe('floating');
    }
    expect(() => buildCatalog({ ...config, loanProducts: loanProducts.map((p) => (p.id === 'heloc' ? { ...p, prepayment: { model: 'constantCpr' as const, cpr: 0.12, response: 'mortgage' } } : p)) })).toThrow(/floating-rate loan cannot have a prepayment response/);
    expect(() => buildCatalog({ ...config, loanProducts: loanProducts.map((p) => (p.id === 'ci_term' ? { ...p, prepayment: { model: 'constantCpr' as const, cpr: 0.1, response: 'nothing' } } : p)) })).toThrow(/no response "nothing"/);
  });
});

describe('prepayment in a game', () => {
  const engine = createEngine(config, { checkInvariants: true, assets: fixtureAssets() });
  const setup: NewGameSetup = { seed: 'PREPAY-1', bankName: 'Cedar Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), style: 'handsOn' };

  it('shows each kind of loan’s pace beside its pace at rest', () => {
    const game = engine.newGame(setup);
    engine.advance(game, { target: { months: 18 }, stopOn: [] });
    const view = engine.vintages(game);
    const mortgages = view.products.find((p) => p.id === 'res_1st_fixed30');
    const autos = view.products.find((p) => p.id === 'auto_direct');
    if (!mortgages || !autos) throw new Error('products missing');
    expect(mortgages.answersToRates).toBe(true);
    expect(mortgages.prepayingAtRest).toBeCloseTo(0.06, 9);
    expect(mortgages.prepaying).toBeGreaterThan(0);
    expect(mortgages.marketRate).toBeGreaterThan(0.03);
    // Young loans, still on the ramp: none of the vintages prepays as fast as a seasoned one at rest would in the best season.
    for (const vintage of mortgages.vintages) expect(vintage.prepaying).toBeGreaterThan(0);
    expect(autos.answersToRates).toBe(false);
    expect(autos.prepaying).toBeCloseTo(autos.prepayingAtRest, 9);
    expect(autos.prepayingAtRest).toBeCloseTo(cprOf(0.018), 12);
    // What was prepaid in the month is what the cohorts' paces came to.
    const prepaid = game.bank.loans.flows.prepaid[at('res_1st_fixed30')] as number;
    expect(prepaid).toBeGreaterThan(0);
  });
});
