import { CREDIT_DRIVERS, cohortsConfig, creditCalibrationConfig, creditConfig, loanProducts, macroModelConfig, tiersConfig } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  balanceLeft,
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
    const calm = steadyRates(model, ordinary, 240);
    loanProducts.forEach((p, i) => {
      const ratio = (calm[i] as number) / p.credit.ttcNco;
      // Ordinary times are a little kinder than the cycle as a whole, which has its recessions in it.
      expect(ratio, `${p.id} in ordinary times`).toBeGreaterThan(0.45);
      expect(ratio, `${p.id} in ordinary times`).toBeLessThan(1.3);
    });
    // The book of ordinary times, then three years of a severe recession's worst.
    const run = book();
    for (let m = 0; m < 240; m++) replayMonth(model, run, ordinary(), m % 3, 0.05);
    const worst = loanProducts.map(() => 0);
    for (let m = 240; m < 276; m++) {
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
  });

  it('loses more on loans made on looser standards', () => {
    const loose = steadyRates(model, ordinary, 120, 1);
    const usual = steadyRates(model, ordinary, 120, 3);
    const tight = steadyRates(model, ordinary, 120, 5);
    for (const id of ['auto_direct', 'ci_term', 'res_1st_fixed30', 'cre_nonowner_retail', 'personal_installment']) {
      const i = at(id);
      expect(loose[i], id).toBeGreaterThan(usual[i] as number);
      expect(usual[i], id).toBeGreaterThan(tight[i] as number);
    }
  });

  it('gives one vintage a hump: consumer loans default most one to two and a half years in, and what it has lost rises and flattens', () => {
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
        hazard.push((run.owed[i] as number) > 0 ? (run.lost[i] as number) / (run.owed[i] as number) : 0);
        total += run.lost[i] as number;
        lost.push(total);
      }
      const peak = hazard.indexOf(Math.max(...hazard));
      expect(peak, id).toBeGreaterThanOrEqual(12);
      expect(peak, id).toBeLessThanOrEqual(30);
      expect(hazard[1], id).toBeLessThan((hazard[peak] as number) / 2);
      // Cumulative losses never fall, and the last year adds less than the second.
      for (let m = 1; m < lost.length; m++) expect(lost[m]).toBeGreaterThanOrEqual(lost[m - 1] as number);
      expect((lost[65] as number) - (lost[53] as number), id).toBeLessThan((lost[23] as number) - (lost[11] as number));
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
