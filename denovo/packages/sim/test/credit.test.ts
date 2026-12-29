import { CREDIT_DRIVERS, cohortsConfig, creditCalibrationConfig, creditConfig, loanProducts, macroModelConfig, tiersConfig } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  addLifetimeLosses,
  balanceLeft,
  chargeOffOdds,
  collectRecoveries,
  createAllowanceForecast,
  createAllowanceWork,
  createDelinquencyFlows,
  LATE,
  LATE_SLOTS,
  lossRates,
  ordinaryForecast,
  readForecast,
  scheduleRecoveries,
  stepDelinquency,
  buildCreditModel,
  concentrationMultiple,
  createBookConditions,
  createCreditState,
  createDrivers,
  createReplayBook,
  createVintageRules,
  CREDIT_DRIVER_AT,
  CREDIT_SERIES,
  cycleOf,
  exposureMultiple,
  lossGivenCover,
  monthlyHazard,
  nationalConditions,
  nationalDrivers,
  ordinaryConditions,
  probabilityAt,
  replayMonth,
  Rng,
  seasoningAges,
  seasoningMultiple,
  stepCredit,
  vintageAges,
  type BookConditions,
  type CreditModel,
  type CreditSeriesSource,
} from '../src/index';

const QUARTERS = cohortsConfig.playerVintageQuarters;
const propertyTypes = macroModelConfig.commercialRealEstate.types.map((type) => type.id);
const model = buildCreditModel(creditConfig, loanProducts, tiersConfig, vintageAges(QUARTERS), propertyTypes);
const at = (id: string) => {
  const i = loanProducts.findIndex((p) => p.id === id);
  if (i < 0) throw new Error(`no product ${id}`);
  return i;
};
const rules = createVintageRules({ products: loanProducts.length, tiers: tiersConfig.labels.length });
loanProducts.forEach((p, i) => {
  if (!p.term.balloon) return;
  rules.balloonQuarter[i] = p.term.months / 3;
  rules.refinancedShare[i] = p.term.refinancedShare ?? 0;
});
const interestOnlyQuarters = Int32Array.from(loanProducts, (p) => (p.term.ioMonths ?? 0) / 3);
const book = (standardsLevel?: number) => createReplayBook(model, { loans: loanProducts, tiers: tiersConfig, quarters: QUARTERS, rules, interestOnlyQuarters, coupon: creditConfig.referenceCoupon, ...(standardsLevel === undefined ? {} : { standardsLevel }) });

/** The economy at rest but for what is given: unemployment at its natural rate and steady, every price growing at the pace of `growth` a year. */
function economy(over: { unemployment?: number; unemploymentBefore?: number; priceGrowth?: number; primeRise?: number } = {}): CreditSeriesSource {
  const natural = 0.045;
  const growth = over.priceGrowth ?? 0;
  return {
    value: (series, monthsAgo) => {
      if (series === CREDIT_SERIES.naturalUnemployment) return natural;
      if (series === CREDIT_SERIES.unemployment) return monthsAgo >= 12 ? (over.unemploymentBefore ?? over.unemployment ?? natural) : (over.unemployment ?? natural);
      if (series === CREDIT_SERIES.prime) return monthsAgo >= 12 ? 0.07 : 0.07 + (over.primeRise ?? 0);
      return 100 * (1 + growth) ** (-monthsAgo / 12);
    },
  };
}
const conditionsOf = (source: CreditSeriesSource): BookConditions => nationalConditions(model, nationalDrivers(model, source, createDrivers(model)), null, createBookConditions(model));
const ordinary = () => ordinaryConditions(model, createBookConditions(model));
const severe = () => conditionsOf(economy({ unemployment: 0.1, unemploymentBefore: 0.065, priceGrowth: -0.13, primeRise: 0 }));

describe('the credit model as built from config', () => {
  it('gives every product a default model, a loss model and a place on its seasoning curve', () => {
    expect(model.products).toBe(loanProducts.length);
    loanProducts.forEach((p, i) => {
      expect(model.pdModels[model.modelOf[i] as number]).toBe(p.credit.pdModel);
      expect(model.scale[i]).toBe(p.credit.cycle.scale);
      for (let k = 0; k < model.buckets; k++) expect(Number.isFinite(model.seasoning[i * model.buckets + k])).toBe(true);
      expect(model.recovery[i]).toBeGreaterThan(0);
      expect(model.recovery[i]).toBeLessThanOrEqual(1);
    });
  });

  it('orders the tiers by their odds of default, the middle tier at the product’s own level', () => {
    loanProducts.forEach((p, i) => {
      const levels = Array.from({ length: model.tiers }, (_, t) => model.intercept[i * model.tiers + t] as number);
      for (let t = 1; t < levels.length; t++) expect(levels[t]).toBeGreaterThan(levels[t - 1] as number);
      const middle = probabilityAt((levels[2] as number) - p.credit.cycle.offset);
      expect(middle * p.credit.lgd).toBeCloseTo(p.credit.ttcNco, 10);
    });
  });

  it('refuses a product that names a model the config does not have', () => {
    const [first, ...rest] = loanProducts;
    if (!first) throw new Error('no products');
    expect(() => buildCreditModel(creditConfig, [{ ...first, credit: { ...first.credit, pdModel: 'nowhere' } }, ...rest], tiersConfig, vintageAges(QUARTERS), propertyTypes)).toThrow(/no default model "nowhere"/);
    expect(() => buildCreditModel(creditConfig, [{ ...first, credit: { ...first.credit, lgdModel: 'nowhere' } }, ...rest], tiersConfig, vintageAges(QUARTERS), propertyTypes)).toThrow(/no loss model "nowhere"/);
    expect(() => buildCreditModel(creditConfig, loanProducts, tiersConfig, vintageAges(QUARTERS), ['office'])).toThrow(/property type/);
  });

  it('reads a seasoning curve as straight lines between its points and flat after the last', () => {
    const curve = { months: [0, 12, 36], multiple: [0.2, 1.4, 1] };
    expect(seasoningMultiple(curve, 0)).toBe(0.2);
    expect(seasoningMultiple(curve, 6)).toBeCloseTo(0.8, 12);
    expect(seasoningMultiple(curve, 12)).toBe(1.4);
    expect(seasoningMultiple(curve, 24)).toBeCloseTo(1.2, 12);
    expect(seasoningMultiple(curve, 400)).toBe(1);
  });

  it('gives the same seasoning to cohorts kept by vintage and by seasoning bucket, age for age', () => {
    const byBucket = buildCreditModel(creditConfig, loanProducts, tiersConfig, seasoningAges([3, 3, 3]), propertyTypes);
    const auto = at('auto_direct');
    // The first three quarters of a vintage grid are the three buckets of three months.
    for (let k = 0; k < 3; k++) expect(byBucket.seasoning[auto * byBucket.buckets + k]).toBeCloseTo(model.seasoning[auto * model.buckets + k] as number, 12);
  });

  it('knows how much of a loan is still owed along its schedule', () => {
    expect(balanceLeft(0.06, 360, 360)).toBe(1);
    expect(balanceLeft(0.06, 400, 360)).toBe(1);
    expect(balanceLeft(0.06, 0, 360)).toBe(0);
    expect(balanceLeft(0, 30, 60)).toBeCloseTo(0.5, 12);
    // A 30-year loan at 6% still owes about 84% after ten years.
    expect(balanceLeft(0.06, 240, 360)).toBeCloseTo(0.837, 2);
    fc.assert(
      fc.property(fc.double({ min: 0, max: 0.2, noNaN: true }), fc.integer({ min: 2, max: 480 }), fc.integer({ min: 1, max: 479 }), (rate, term, left) => {
        fc.pre(left < term);
        const now = balanceLeft(rate, left, term);
        return now > 0 && now < 1 && balanceLeft(rate, left - 1, term) < now;
      }),
    );
  });
});

describe('what a default loses', () => {
  it('loses more the less the collateral covers, between the floor and everything', () => {
    fc.assert(
      fc.property(fc.double({ min: 0.05, max: 0.95, noNaN: true }), fc.double({ min: 0.5, max: 3, noNaN: true }), fc.double({ min: 0, max: 0.3, noNaN: true }), fc.double({ min: 0.2, max: 3, noNaN: true }), fc.double({ min: 0.01, max: 0.5, noNaN: true }), (recovery, elasticity, floor, cover, fall) => {
        const here = lossGivenCover(recovery, elasticity, floor, cover);
        const worse = lossGivenCover(recovery, elasticity, floor, cover * (1 - fall));
        return here >= floor && here <= 1 && worse >= here;
      }),
    );
  });

  it('makes a product’s ordinary book lose its loss in ordinary times, new loans more and old loans less', () => {
    for (const id of ['res_1st_fixed30', 'auto_direct', 'cre_nonowner_office', 'heloc', 'farmland']) {
      const i = at(id);
      const product = loanProducts[i];
      if (!product) throw new Error(id);
      // A loan just made, and one near the end of its term.
      const first = model.ordinaryLoss[i * model.buckets] as number;
      const midway = Math.min(model.buckets - 1, Math.floor((Math.min(product.term.months, product.term.amortMonths) - 3) / 3));
      expect(first, id).toBeGreaterThan(product.credit.lgd);
      expect(model.ordinaryLoss[i * model.buckets + midway], id).toBeLessThan(product.credit.lgd);
      expect(model.ordinaryCover[i * model.buckets + midway], id).toBeGreaterThan(model.ordinaryCover[i * model.buckets] as number);
    }
    // A loan whose collateral is not followed loses the same at every age.
    const personal = at('personal_installment');
    expect(model.ordinaryLoss[personal * model.buckets]).toBe(loanProducts[personal]?.credit.lgd);
  });

  it('draws harder on lines under stress, and leaves other loans alone', () => {
    expect(exposureMultiple(model, at('ci_term'), 1)).toBe(1);
    expect(exposureMultiple(model, at('ci_line'), 0)).toBe(1);
    const line = exposureMultiple(model, at('ci_line'), 1);
    const half = exposureMultiple(model, at('ci_line'), 0.5);
    expect(line).toBeGreaterThan(half);
    expect(half).toBeGreaterThan(1);
    // 42% drawn: half of the rest drawn before default in ordinary times, three quarters under stress.
    expect(line).toBeCloseTo((1 + 0.75 * (0.58 / 0.42)) / (1 + 0.5 * (0.58 / 0.42)), 12);
  });
});

describe('what defaults answer to', () => {
  it('reads nothing from an economy at rest', () => {
    const drivers = nationalDrivers(model, economy(), createDrivers(model));
    for (const value of drivers.values) expect(Math.abs(value)).toBeLessThan(1e-12);
    for (let p = 0; p < model.products; p++) expect(Math.abs(cycleOf(model, p, drivers))).toBeLessThan(1e-12);
  });

  it('raises every product’s defaults when unemployment rises, and the right ones when a price falls', () => {
    const rest = nationalDrivers(model, economy(), createDrivers(model));
    const slump = nationalDrivers(model, economy({ unemployment: 0.08, unemploymentBefore: 0.05 }), createDrivers(model));
    for (let p = 0; p < model.products; p++) expect(cycleOf(model, p, slump)).toBeGreaterThan(cycleOf(model, p, rest));
    const falling = nationalDrivers(model, economy({ priceGrowth: -0.1 }), createDrivers(model));
    expect(falling.values[CREDIT_DRIVER_AT.housePrices]).toBeCloseTo(-0.1, 10);
    for (const id of ['res_1st_fixed30', 'cre_nonowner_office', 'auto_direct', 'farmland']) expect(cycleOf(model, at(id), falling)).toBeGreaterThan(0);
    // Unsecured business credit does not answer to prices.
    expect(cycleOf(model, at('ci_term'), falling)).toBe(0);
  });

  it('counts a rise in rates and never a fall', () => {
    const up = nationalDrivers(model, economy({ primeRise: 0.03 }), createDrivers(model));
    const down = nationalDrivers(model, economy({ primeRise: -0.03 }), createDrivers(model));
    expect(up.values[CREDIT_DRIVER_AT.rateRise]).toBeCloseTo(0.03, 12);
    expect(down.values[CREDIT_DRIVER_AT.rateRise]).toBe(0);
    expect(cycleOf(model, at('ci_line'), up)).toBeGreaterThan(0);
    expect(cycleOf(model, at('res_1st_fixed30'), up)).toBe(0);
  });

  it('keeps every coefficient on the side its driver works', () => {
    const lowers = new Set(['housePrices', 'commercialRealEstate', 'vehiclePrices', 'farmPrices']);
    for (const pd of Object.values(creditConfig.pd)) for (const driver of CREDIT_DRIVERS) expect(lowers.has(driver) ? pd[driver] <= 0 : pd[driver] >= 0).toBe(true);
  });

  it('turns a yearly probability into the monthly one that compounds to it', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 0.999, noNaN: true }), (yearly) => {
        const monthly = monthlyHazard(yearly);
        return Math.abs(1 - (1 - monthly) ** 12 - yearly) < 1e-9;
      }),
    );
    expect(monthlyHazard(1)).toBe(1);
  });

  it('answers more sharply past the guidance on commercial real estate, up to a limit', () => {
    const { concentration } = creditConfig;
    expect(concentrationMultiple(model, 0, 0)).toBe(1);
    expect(concentrationMultiple(model, concentration.commercialRealEstate.ofCapital, concentration.construction.ofCapital)).toBe(1);
    expect(concentrationMultiple(model, concentration.commercialRealEstate.ofCapital * 2, 0)).toBeCloseTo(1 + concentration.perMultiple, 12);
    expect(concentrationMultiple(model, 0, concentration.construction.ofCapital * 1.5)).toBeCloseTo(1 + concentration.perMultiple / 2, 12);
    expect(concentrationMultiple(model, 100, 100)).toBe(concentration.highest);
  });
});

/** A book run for `months` in the given conditions; returns each product's yearly loss rate over the last year. */
function steadyRates(model_: CreditModel, conditions: () => BookConditions, months: number, standardsLevel?: number): number[] {
  const run = book(standardsLevel);
  const lost = loanProducts.map(() => 0);
  const owed = loanProducts.map(() => 0);
  for (let m = 0; m < months; m++) {
    replayMonth(model_, run, conditions(), m % 3, 0.05);
    if (m < months - 12) continue;
    for (let p = 0; p < loanProducts.length; p++) {
      lost[p] = (lost[p] as number) + (run.lost[p] as number);
      owed[p] = (owed[p] as number) + (run.owed[p] as number) / 12;
    }
  }
  return lost.map((amount, p) => amount / (owed[p] as number));
}

describe('a book of every product', () => {
  // Without the economy as it went, which only a machine with the data has: an economy at rest, and one in a severe recession.
  it('loses about its figure for the cycle in ordinary times, and several times that in a severe recession', () => {
    // One book: fifteen years of ordinary times, the last of them measured, then three years of a severe recession's worst.
    const run = book();
    const lostCalm = loanProducts.map(() => 0);
    const owedCalm = loanProducts.map(() => 0);
    for (let m = 0; m < 180; m++) {
      replayMonth(model, run, ordinary(), m % 3, 0.05);
      if (m < 168) continue;
      for (let p = 0; p < loanProducts.length; p++) {
        lostCalm[p] = (lostCalm[p] as number) + (run.lost[p] as number);
        owedCalm[p] = (owedCalm[p] as number) + (run.owed[p] as number) / 12;
      }
    }
    const calm = lostCalm.map((amount, p) => amount / (owedCalm[p] as number));
    loanProducts.forEach((p, i) => {
      const ratio = (calm[i] as number) / p.credit.ttcNco;
      // Ordinary times are a little kinder than the cycle as a whole, which has its recessions in it.
      expect(ratio, `${p.id} in ordinary times`).toBeGreaterThan(0.45);
      expect(ratio, `${p.id} in ordinary times`).toBeLessThan(1.3);
    });
    const worst = loanProducts.map(() => 0);
    for (let m = 180; m < 216; m++) {
      replayMonth(model, run, severe(), m % 3, 0.05);
      for (let p = 0; p < loanProducts.length; p++) worst[p] = Math.max(worst[p] as number, (12 * (run.lost[p] as number)) / (run.owed[p] as number));
    }
    loanProducts.forEach((p, i) => {
      if (creditCalibrationConfig.peakInEpisode[p.id]) return;
      const ratio = (worst[i] as number) / p.credit.severeNco;
      expect(ratio, `${p.id} in a severe recession`).toBeGreaterThan(0.4);
      // Three years held at the worst of it, which no recession is: well past the figure for one, and not without bound.
      expect(ratio, `${p.id} in a severe recession`).toBeLessThan(5);
      expect(worst[i], `${p.id} in a severe recession`).toBeGreaterThan(2 * (calm[i] as number));
    });
    // 216 months of a book of every product.
  }, 20_000);

  it('loses more on loans made on looser standards', () => {
    const loose = steadyRates(model, ordinary, 120, 1);
    const usual = steadyRates(model, ordinary, 120, 3);
    const tight = steadyRates(model, ordinary, 120, 5);
    for (const id of ['auto_direct', 'ci_term', 'res_1st_fixed30', 'cre_nonowner_retail', 'personal_installment']) {
      const i = at(id);
      expect(loose[i], id).toBeGreaterThan(usual[i] as number);
      expect(usual[i], id).toBeGreaterThan(tight[i] as number);
    }
    // Three books of every product, ten years each.
  }, 20_000);

  it('gives one vintage a hump: consumer loans are charged off most one to three years in, and what has been charged off rises and flattens', () => {
    for (const id of ['auto_direct', 'personal_installment']) {
      const i = at(id);
      const run = book();
      const lending = loanProducts.map((_, p) => (p === i ? 1 : 0));
      const none = loanProducts.map(() => 0);
      const hazard: number[] = [];
      const lost: number[] = [];
      let total = 0;
      for (let m = 0; m < 66; m++) {
        replayMonth(model, run, ordinary(), m % 3, 0, m === 0 ? lending : none);
        // What is charged off, before anything comes back on it: a default made at 12 to 30 months is charged off four to six months on.
        const off = run.behind.chargedOff[i] as number;
        hazard.push(off);
        total += off;
        lost.push(total);
      }
      const peak = hazard.indexOf(Math.max(...hazard));
      // In dollars the peak comes sooner than in the odds, since less is owed every month.
      expect(peak, id).toBeGreaterThanOrEqual(10);
      expect(peak, id).toBeLessThanOrEqual(36);
      // Little is charged off in the first months, though that is when most is owed.
      expect(hazard[4], id).toBeLessThan((hazard[peak] as number) / 2);
      // What has been charged off never falls, and the last year adds less than the third.
      for (let m = 1; m < lost.length; m++) expect(lost[m]).toBeGreaterThanOrEqual(lost[m - 1] as number);
      expect((lost[65] as number) - (lost[53] as number), id).toBeLessThan((lost[35] as number) - (lost[23] as number));
    }
  });

  it('loses more on a mortgage made at the top of the market than on one made before it', () => {
    const i = at('res_1st_fixed30');
    const none = loanProducts.map(() => 0);
    const lending = loanProducts.map((_, p) => (p === i ? 1 : 0));
    const rising = () => conditionsOf(economy({ priceGrowth: 0.06 }));
    const falling = () => conditionsOf(economy({ unemployment: 0.07, unemploymentBefore: 0.07, priceGrowth: -0.1 }));
    // One vintage made five years before prices turn, one made the month before.
    const early = book();
    const late = book();
    for (let m = 0; m < 60; m++) {
      replayMonth(model, early, rising(), m % 3, 0, m === 0 ? lending : none);
      replayMonth(model, late, rising(), m % 3, 0, m === 59 ? lending : none);
    }
    let lostEarly = 0;
    let lostLate = 0;
    for (let m = 60; m < 96; m++) {
      replayMonth(model, early, falling(), m % 3, 0, none);
      replayMonth(model, late, falling(), m % 3, 0, none);
      lostEarly += (run(early, i).lost as number) / (run(early, i).owed as number);
      lostLate += (run(late, i).lost as number) / (run(late, i).owed as number);
    }
    // Young as it is, which by itself would make it default less.
    expect(lostLate).toBeGreaterThan(1.4 * lostEarly);
  });
});

/** A product's month in a replay book. */
function run(of: ReturnType<typeof book>, product: number): { readonly lost: number; readonly owed: number } {
  return { lost: of.lost[product] as number, owed: of.owed[product] as number };
}

describe('the factors lenders share', () => {
  const seeded = (n: number) => new Rng([n, 2, 3, 4]);

  it('move the same way from the same seed, and only fade without one', () => {
    const a = createCreditState(model, 5);
    const b = createCreditState(model, 5);
    for (let m = 0; m < 24; m++) {
      stepCredit(model, a, { nation: seeded(m + 1), areas: seeded(m + 100) }, false);
      stepCredit(model, b, { nation: seeded(m + 1), areas: seeded(m + 100) }, false);
    }
    expect(a).toEqual(b);
    expect(a.factor.some((value) => value !== 0)).toBe(true);
    expect(Array.from(a.area ?? []).some((value) => value !== 0)).toBe(true);
    const before = structuredClone(a);
    a.local[0] = 0.4;
    stepCredit(model, a, null, true);
    a.factor.forEach((value, i) => expect(Math.abs(value)).toBeLessThanOrEqual(Math.abs(before.factor[i] as number)));
    expect(a.local[0]).toBeCloseTo(0.4 * creditConfig.drivers.localCarryOver, 12);
  });

  it('does not let the areas’ draws move the nation’s', () => {
    const withAreas = createCreditState(model, 40);
    const without = createCreditState(model, null);
    for (let m = 0; m < 12; m++) {
      stepCredit(model, withAreas, { nation: seeded(m + 1), areas: seeded(m + 100) }, false);
      stepCredit(model, without, { nation: seeded(m + 1), areas: seeded(m + 100) }, false);
    }
    expect(withAreas.factor).toEqual(without.factor);
    expect(without.area).toBeNull();
  });

  it('stand about as far from nothing as the config says', () => {
    const state = createCreditState(model, null);
    const rng = { nation: seeded(7), areas: seeded(8) };
    const m = model.pdModels.indexOf('business');
    let sum = 0;
    const months = 20_000;
    for (let i = 0; i < months; i++) {
      stepCredit(model, state, rng, false);
      sum += (state.factor[m] as number) ** 2;
    }
    expect(Math.sqrt(sum / months)).toBeCloseTo(creditConfig.pd['business']?.factor.sd ?? 0, 1);
  });

  it('adds a model’s factor to what its products meet', () => {
    const drivers = nationalDrivers(model, economy(), createDrivers(model));
    const factor = model.pdModels.map((id) => (id === 'card' ? 0.3 : 0));
    const met = nationalConditions(model, drivers, factor, createBookConditions(model));
    expect(met.cycle[at('credit_card_consumer')]).toBeCloseTo(0.3, 12);
    expect(met.cycle[at('ci_term')]).toBeCloseTo(0, 12);
  });
});

describe('loans that fall behind', () => {
  const seasoned = () => {
    const run = book();
    for (let m = 0; m < 48; m++) replayMonth(model, run, ordinary(), m % 3, 0.05);
    return run;
  };

  it('moves balances among the stages and takes only charge-offs and sold collateral off the books', () => {
    const run = seasoned();
    const { grid } = run;
    const late = grid.late as Float64Array;
    const perProduct = grid.tiers * grid.buckets;
    const owedBefore = loanProducts.map((_, p) => Array.from(grid.balance.subarray(p * perProduct, (p + 1) * perProduct)).reduce((a, b) => a + b, 0));
    const flows = createDelinquencyFlows(loanProducts.length);
    stepDelinquency(model, grid, 0, run.rates, flows);
    loanProducts.forEach((p, i) => {
      const owed = Array.from(grid.balance.subarray(i * perProduct, (i + 1) * perProduct)).reduce((a, b) => a + b, 0);
      expect((owedBefore[i] as number) - owed, p.id).toBeCloseTo((flows.chargedOff[i] as number) + (flows.liquidated[i] as number), 9);
      expect(flows.entered[i], p.id).toBeGreaterThan(0);
      expect(flows.cured[i], p.id).toBeGreaterThan(0);
      // A loan charged off whole is expected to bring something back; one written down to its collateral is not charged off for that part.
      if (model.collections[i] === 1) expect(flows.recoverable[i], p.id).toBeGreaterThan(0);
      else expect(flows.recoverable[i], p.id).toBe(0);
    });
    for (let cell = 0; cell < grid.cells; cell++) {
      let behind = 0;
      for (let s = 0; s < LATE_SLOTS; s++) {
        expect(late[cell * LATE_SLOTS + s]).toBeGreaterThanOrEqual(0);
        behind += late[cell * LATE_SLOTS + s] as number;
      }
      expect(behind).toBeLessThanOrEqual((grid.balance[cell] as number) * (1 + 1e-12) + 1e-15);
    }
  });

  it('charges off, in a steady book, the defaults the probability gives', () => {
    // A book that neither grows nor changes: what is charged off each month, with what it loses, is the hazard on what is paying.
    const run = book();
    for (let m = 0; m < 180; m++) replayMonth(model, run, ordinary(), m % 3, 0);
    const { grid } = run;
    const late = grid.late as Float64Array;
    for (const id of ['auto_direct', 'ci_term', 'credit_card_consumer', 'res_1st_fixed15']) {
      const i = at(id);
      const perProduct = grid.tiers * grid.buckets;
      let expected = 0;
      for (let cell = i * perProduct; cell < (i + 1) * perProduct; cell++) {
        let behind = 0;
        for (let s = 0; s < LATE_SLOTS; s++) behind += late[cell * LATE_SLOTS + s] as number;
        expected += ((grid.balance[cell] as number) - behind) * (run.rates.month[cell] as number);
      }
      const lost = (run.behind.chargedOff[i] as number) - (run.behind.recoverable[i] as number);
      expect(lost / expected, id).toBeGreaterThan(0.9);
      expect(lost / expected, id).toBeLessThan(1.1);
    }
  });

  it('keeps loans 30 days late that will catch up apart from those that will not, and never charges off the first', () => {
    const quiet = buildCreditModel({ ...creditConfig, delinquency: Object.fromEntries(Object.entries(creditConfig.delinquency).map(([id, d]) => [id, { ...d, late: 0.02 }])) }, loanProducts.map((p) => ({ ...p, credit: { ...p.credit, ttcNco: 0 } })), tiersConfig, vintageAges(QUARTERS), propertyTypes);
    const run = createReplayBook(quiet, { loans: loanProducts, tiers: tiersConfig, quarters: QUARTERS, rules, interestOnlyQuarters, coupon: creditConfig.referenceCoupon });
    let off = 0;
    for (let m = 0; m < 36; m++) {
      replayMonth(quiet, run, ordinaryConditions(quiet, createBookConditions(quiet)), m % 3, 0.05);
      off += run.behind.chargedOff.reduce((a, b) => a + b, 0);
    }
    // No loan defaults, to ten digits: none is in trouble, every late loan is a missed payment, and nothing is charged off.
    expect(off).toBeLessThan(1e-8);
    const i = at('auto_direct');
    expect(run.late[i * LATE_SLOTS + LATE.missed]).toBeGreaterThan(0);
    for (const slot of [LATE.troubled, LATE.days60, LATE.days90, LATE.liquidation]) expect(run.late[i * LATE_SLOTS + slot]).toBeLessThan(1e-9);
    // About the share that misses a payment each month over the share that catches up.
    expect((run.late[i * LATE_SLOTS + LATE.missed] as number) / (run.owed[i] as number)).toBeCloseTo(0.02 / (quiet.lateCure[i] as number), 1);
  });

  it('brings recoveries in over the months the config gives, and all of them', () => {
    const { fromMonth, toMonth } = creditConfig.recoveries;
    const ring = new Float64Array(loanProducts.length * toMonth);
    const flows = createDelinquencyFlows(loanProducts.length);
    flows.recoverable[3] = 1901;
    scheduleRecoveries(model, ring, flows, true);
    const got = new Float64Array(loanProducts.length);
    const byMonth: number[] = [];
    for (let m = 1; m <= toMonth + 2; m++) {
      collectRecoveries(model, ring, got);
      byMonth.push(got[3] as number);
      expect(got.reduce((a, b) => a + b, 0)).toBe(got[3]);
    }
    // Whole cents each month from the first month of the span to the last, the odd cents with the last.
    expect(byMonth.slice(0, fromMonth - 1).every((amount) => amount === 0)).toBe(true);
    expect(byMonth[fromMonth - 1]).toBe(100);
    expect(byMonth[toMonth - 1]).toBe(101);
    expect(byMonth.slice(toMonth).every((amount) => amount === 0)).toBe(true);
    expect(byMonth.reduce((a, b) => a + b, 0)).toBe(1901);
  });
});

describe('the allowance for credit losses', () => {
  const lives = { interestOnlyQuarters, balloonQuarter: rules.balloonQuarter, smm: Float64Array.from(loanProducts, (p) => (p.prepayment.model === 'constantSmm' ? p.prepayment.smm : 1 - (1 - p.prepayment.cpr) ** (1 / 12))) };
  const ones = new Float64Array(loanProducts.length).fill(1);
  const forecastAt = (cycle: number, stress = 0) => {
    const forecast = createAllowanceForecast(model);
    forecast.cycle.fill(cycle);
    forecast.stress = stress;
    return forecast;
  };
  const allowance = (run: ReturnType<typeof book>, forecast = ordinaryForecast(model, createAllowanceForecast(model))) => {
    const funded = new Float64Array(loanProducts.length);
    const unfunded = new Float64Array(loanProducts.length);
    addLifetimeLosses(model, run.grid, 0, run.rates, lives, forecast, ones, 1, createAllowanceWork(model), funded, unfunded);
    return { funded, unfunded };
  };
  const newLoans = (times: number) => {
    const run = book();
    replayMonth(model, run, ordinary(), 0, 0, loanProducts.map(() => times));
    return run;
  };

  it('reuses allowance and loss work across sparse, empty and replenished grids without carrying stale cohorts', () => {
    const work = createAllowanceWork(model);
    const run = newLoans(100);
    const amounts = run.grid.balance.slice();
    const conditions = ordinary();
    const forecast = forecastAt(0.6, 0.5);
    const length = loanProducts.length;
    for (const stride of [1, 2, 0, 3, 1]) {
      run.grid.balance.set(amounts.map((x, i) => stride && i % stride === 0 ? x : 0));
      lossRates(model, run.grid, 0, conditions, run.rates);
      const funded = new Float64Array(length);
      const unfunded = new Float64Array(length);
      addLifetimeLosses(model, run.grid, 0, run.rates, lives, forecast, ones, 1, work, funded, unfunded);
      expect({ funded, unfunded }).toEqual(allowance(run, forecast));
      if (!stride) {
        for (const row of Object.values(run.rates)) expect(row.every((x: number) => x === 0)).toBe(true);
        expect([...funded, ...unfunded].every(x => x === 0)).toBe(true);
      } else expect(funded.some(x => x > 0)).toBe(true);
    }
  });

  it('provides for a loan’s whole life the day it is made, in step with what is lent', () => {
    const one = allowance(newLoans(1));
    const two = allowance(newLoans(2));
    loanProducts.forEach((p, i) => {
      expect(one.funded[i], p.id).toBeGreaterThan(0);
      expect(two.funded[i], p.id).toBeCloseTo(2 * (one.funded[i] as number), 12);
      // Several years of a long loan's losses, about a year of a line's: more than a year of the product's figure for anything that lasts, and never all of it.
      const years = ((one.funded[i] as number) + (one.unfunded[i] as number)) / p.credit.ttcNco;
      expect(years, p.id).toBeGreaterThan(0.2);
      expect(years, p.id).toBeLessThan(14);
    });
    const years = (id: string) => ((one.funded[at(id)] as number) + (one.unfunded[at(id)] as number)) / (loanProducts[at(id)]?.credit.ttcNco ?? 1);
    expect(years('res_1st_fixed30')).toBeGreaterThan(years('res_1st_fixed15'));
    expect(years('res_1st_fixed15')).toBeGreaterThan(years('auto_direct'));
    expect(years('auto_direct')).toBeGreaterThan(years('ci_line'));
  });

  it('keeps apart what a line is expected to lose on what has yet to be drawn', () => {
    const { funded, unfunded } = allowance(newLoans(1));
    loanProducts.forEach((p, i) => {
      // A loan drawn over months is all still to come but its first part: lent evenly over its year, about half of the rest of it is out on average.
      if (p.credit.draw) {
        const toCome = (unfunded[i] as number) / (funded[i] as number) / (p.credit.draw.months - 1);
        expect(toCome, p.id).toBeGreaterThan(0.4);
        return expect(toCome, p.id).toBeLessThan(0.65);
      }
      if (!p.credit.line) return expect(unfunded[i], p.id).toBe(0);
      const share = (unfunded[i] as number) / ((funded[i] as number) + (unfunded[i] as number));
      const spare = (1 - p.credit.line.utilization) / p.credit.line.utilization;
      const drawn = (creditConfig.exposure.conversion[p.credit.line.kind]?.base ?? 0) * spare;
      expect(share, p.id).toBeCloseTo(drawn / (1 + drawn), 9);
    });
  });

  it('answers to the forecast for as long as it runs, and to the long run after it', () => {
    const run = newLoans(1);
    const calm = allowance(run);
    const bad = allowance(run, forecastAt(1.5, 1));
    const good = allowance(run, forecastAt(-1));
    const { forecastQuarters, reversionQuarters } = creditConfig.allowance;
    loanProducts.forEach((p, i) => {
      const total = (a: typeof calm) => (a.funded[i] as number) + (a.unfunded[i] as number);
      expect(total(bad), p.id).toBeGreaterThan(total(calm));
      expect(total(good), p.id).toBeLessThan(total(calm));
    });
    // A loan that outlives the forecast feels it less: two bad years multiply a five-year loan's allowance by more than a thirty-year mortgage's.
    const lift = (id: string) => (bad.funded[at(id)] as number) / (calm.funded[at(id)] as number);
    expect(lift('auto_direct')).toBeGreaterThan(1.5);
    expect(forecastQuarters + reversionQuarters).toBeLessThan(40);
  });

  // 2026-12-25, Stage 34: a missed payment no longer carries nothing. It is reserved like a loan that pays (the owner; `reserve-missed.test.ts`).
  it('holds, for a loan already behind, what a default loses for the share of its stage that goes on to be charged off, and for a missed payment what a loan that pays carries', () => {
    const run = book();
    const i = at('ci_term');
    const cell = (i * run.grid.tiers + 2) * run.grid.buckets + 3;
    run.grid.balance[cell] = 100;
    run.grid.coupon[cell] = 0.07;
    run.grid.remTerm[cell] = 50;
    (run.grid.severity as Float32Array)[cell] = 1;
    (run.grid.value as Float32Array)[cell] = 1;
    const late = run.grid.late as Float64Array;
    const odds = chargeOffOdds(model, i, new Float64Array(LATE_SLOTS));
    expect(Array.from(odds)).toEqual([0, model.reaches[i], model.reaches[i], 1, 0]);
    const conditions = ordinary();
    const lossNow = loanProducts[i]?.credit.lgd ?? 0;
    late.fill(0);
    lossRates(model, run.grid, 0, conditions, run.rates);
    const paying = allowance(run).funded[i] as number;
    expect(paying).toBeGreaterThan(0);
    late[cell * LATE_SLOTS + LATE.missed] = 100;
    expect(allowance(run).funded[i]).toBe(paying);
    for (const slot of [LATE.troubled, LATE.days60, LATE.days90, LATE.liquidation]) {
      late.fill(0);
      late[cell * LATE_SLOTS + slot] = 100;
      lossRates(model, run.grid, 0, conditions, run.rates);
      expect(allowance(run).funded[i], String(slot)).toBeCloseTo(100 * (odds[slot] as number) * lossNow, 9);
    }
  });

  it('reads a forecast from a path of the economy, with what the bank’s counties and the shared factors add fading', () => {
    const rest = (): CreditSeriesSource => economy();
    const slump = (): CreditSeriesSource => economy({ unemployment: 0.08, unemploymentBefore: 0.05 });
    const none = model.pdModels.map(() => 0);
    const flat = loanProducts.map(() => 0);
    const calm = readForecast(model, rest, flat, none, 0, createDrivers(model), createAllowanceForecast(model));
    expect(Array.from(calm.cycle).every((value) => Math.abs(value) < 1e-12)).toBe(true);
    const bad = readForecast(model, slump, flat, none, 0.7, createDrivers(model), createAllowanceForecast(model));
    expect(bad.stress).toBe(0.7);
    const quarters = creditConfig.allowance.forecastQuarters;
    const i = at('ci_term');
    expect(bad.cycle[i * quarters]).toBeGreaterThan(0.5);
    expect(bad.cycle[i * quarters + quarters - 1]).toBeCloseTo(bad.cycle[i * quarters] as number, 12);
    // A county's own trouble, and a factor, are in the first quarter and mostly gone by the last.
    const local = loanProducts.map((_, p) => (p === i ? 0.4 : 0));
    const withLocal = readForecast(model, rest, local, none, 0, createDrivers(model), createAllowanceForecast(model));
    expect(withLocal.cycle[i * quarters]).toBeGreaterThan(0.3);
    expect(withLocal.cycle[i * quarters + quarters - 1]).toBeLessThan((withLocal.cycle[i * quarters] as number) / 2);
    expect(withLocal.cycle[at('auto_direct') * quarters]).toBeCloseTo(0, 12);
  });
});
